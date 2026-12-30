// src/types/scenario.ts
// Phase 4: scenario testing data model.
import type { ConfluenceState } from './confluence';

export type ProjectMode = 'manual' | 'ai';
export type ProjectStatus = 'Draft' | 'Approved' | 'Completed';
/** Asal project: dibuat dari impor file, atau dari form manual. Data lama tanpa field ini dianggap manual. */
export type ProjectSource = 'import' | 'manual';
export type RunResult = 'Pass' | 'Fail' | 'Blocked';
export type ScenarioType = 'Normal' | 'Variasi' | 'Abnormal';

/** Halaman SC yang dibuat saat persetujuan project (Phase 9 Requirement 15). */
export type ScPageRef = {
  pageId: string;
  pageUrl: string;
};

/**
 * Phase 11: keadaan sinkronisasi project tertaut ke halaman SC yang sudah ada. Seluruh isinya
 * opsional kecuali baseResults, dan data lama tidak memilikinya.
 */
export type ScSyncState = {
  /**
   * Base_Hasil: hasil TC terakhir yang diketahui sama antara aplikasi dan Confluence, per tcId
   * (ScenarioTestCase.id). null berarti NOT RUN.
   */
  baseResults: Record<string, RunResult | null>;
  /** ISO 8601, waktu sinkronisasi terakhir yang berhasil. */
  lastSyncedAt?: string;
  /** TC lokal yang nomornya cocok tetapi nama Scenario berbeda dari halaman. */
  mismatchedTcIds?: string[];
  /** TC yang hasilnya bentrok (lokal dan Confluence sama-sama berubah dari Base_Hasil). */
  conflictTcIds?: string[];
  /** TC lokal yang tidak ada di halaman ("Tidak ada di halaman"); tidak dikirim ke Confluence. */
  missingTcIds?: string[];
  /**
   * TC yang bentroknya diselesaikan dengan "Kirim punya saya": hasil lokal dipertahankan sampai terkirim
   * (markSent membersihkannya). Selama TC ada di sini dan hasil halaman masih sama dengan
   * `sendLocalRemote[tcId]`, sinkronisasi tidak menandai bentrok yang sama lagi.
   */
  sendLocalTcIds?: string[];
  /** Hasil halaman (null = NOT RUN) saat user memilih "Kirim punya saya", per tcId di sendLocalTcIds. */
  sendLocalRemote?: Record<string, RunResult | null>;
};

/**
 * Phase 11 Part 2 task 21.1 (Requirement 13): satu collaborator di cache `Project.collaborators`. Salinan dari
 * properti halaman `qav.collab` ditambah hasil penelusuran riwayat versi halaman SC.
 */
export type ProjectCollaborator = {
  pn: string;
  name: string;
  role: 'creator' | 'collaborator';
  /** ISO 8601; kosong bila tidak diketahui. */
  joinedAt: string;
  /** Waktu (string dari Confluence) orang ini terakhir mengubah SC Page. Hanya ada bila editCount > 0. */
  lastEditAt?: string;
  /** Jumlah versi halaman yang dibuat orang ini. Tidak ada bila riwayat versi belum pernah terbaca. */
  editCount?: number;
};

/** Pengubah terakhir halaman SC (cadangan bila riwayat versi tidak terbaca). */
export type ScLastEditor = { name: string; at: string };

/** Perubahan halaman SC oleh pengubah yang tidak cocok dengan satu pun collaborator ("Lainnya"). */
export type ScOtherEdits = { editCount: number; lastEditAt?: string };

export type Project = {
  id: string;
  title: string;
  productId: string; // must exist in PRODUCT_APPS
  mode: ProjectMode;
  frdText: string | null; // null for 'manual'; non-blank for 'ai'
  trdText: string | null; // null for 'manual' and for a blank TRD
  confluenceFolderUrl: string | null; // folder (parent page) link, parsed and allowlisted when stored
  status: ProjectStatus;
  createdAt: string; // ISO 8601
  /**
   * Opsional. Waktu interaksi terakhir user dengan project (dibuka atau diubah), ISO 8601. Dipakai urutan tabel
   * project terbaru di Dashboard. Data lama tidak memilikinya dan dibaca sebagai `createdAt`. Nilai rusak dibuang
   * saat dimuat tanpa menolak state, sehingga STATE_VERSION tetap 2.
   */
  lastActivityAt?: string;
  /**
   * Opsional. 'import' untuk project dari impor file (label "Generate File"). Project manual tidak
   * menulis field ini, sehingga data lama dan project manual sama-sama dibaca sebagai manual.
   */
  source?: ProjectSource;
  /** Opsional. Terisi saat Setuju dan Lanjutkan membuat halaman SC. Data lama tidak memilikinya. */
  scPage?: ScPageRef;
  /**
   * Opsional. Draft hasil testing (Pass/Fail/Blocked dan evidence) yang disimpan setiap kali
   * status atau evidence berubah, sehingga progres tetap ada saat user keluar dari layar run.
   * Hanya berisi test case milik project ini, berurutan sesuai order. Data lama tidak memilikinya.
   */
  draftResults?: RunTestCaseResult[];
  /**
   * Opsional. Id evidence yang sudah terunggah ke halaman SC (status sent). Evidence ini tidak bisa
   * dihapus dari layar run, agar catatan di Confluence tetap sesuai. Data lama tidak memilikinya.
   */
  sentEvidenceIds?: string[];
  /**
   * Opsional (Phase 11 task 17.1). Nama berkas lampiran yang benar-benar terunggah ke halaman SC, per id
   * evidence (evidenceId -> nama). Nama evidence terkirim tidak berubah walau evidence lain dihapus, sehingga
   * penghapusan di halaman selalu mengenai lampiran yang benar. Evidence terkirim data lama tidak punya entri
   * dan memakai nama turunan dari rencana lampiran. Project tanpa field ini memakai penamaan lama.
   */
  sentFilenames?: Record<string, string>;
  /**
   * Opsional. Key epic Jira (contoh SQABRIMO26-8976) dari link epic yang ditempel tester. Dipakai
   * untuk membuat Test Set saat SC Page dibuat (Phase 9 Requirement 92, 93). Data lama tidak memilikinya.
   */
  jiraEpicKey?: string;
  /**
   * Opsional (Phase 12 Requirement 48). Key_Jira_Task huruf besar (lolos `parseJiraIssueKey(key) === key`) yang
   * menjadi cakupan defect project. Data lama tidak memilikinya; nilai rusak dibuang saat dimuat tanpa menolak state.
   */
  jiraTaskKey?: string;
  /** Opsional. Judul issue Jira Task saat diperiksa, dipangkas. Tidak pernah ada tanpa `jiraTaskKey`. */
  jiraTaskTitle?: string;
  /** Opsional. Key Test Set Jira yang sudah dibuat untuk project ini (Requirement 93.7, 95.1). */
  jiraTestSetKey?: string;
  /**
   * Opsional. true bila Test Set sudah ditautkan ke epic (Requirement 98.4). Data lama tanpa penanda
   * dianggap belum tertaut dan dicoba tautkan sekali.
   */
  jiraTestSetLinked?: boolean;
  /** Opsional. Key issue Test Jira per TC: tcId (ScenarioTestCase.id) -> key Test (Requirement 95.1). */
  jiraTestKeys?: Record<string, string>;
  /**
   * Opsional. true bila SC Page sudah memuat macro Test (Requirement 100). Data lama tanpa penanda
   * dianggap belum ter-update.
   */
  jiraScPagePatched?: boolean;
  /**
   * Opsional (Phase 11). true bila project ditautkan ke halaman SC yang sudah ada (bukan pembuat
   * halamannya). Data lama tidak memilikinya dan dibaca sebagai false.
   */
  scShared?: boolean;
  /** Opsional (Phase 11). Base_Hasil dan penanda sinkronisasi untuk project tertaut. */
  scSync?: ScSyncState;
  /**
   * Opsional (Phase 11 task 15.1). Status TC terakhir yang berhasil ditulis ke halaman SC, per tcId
   * (ScenarioTestCase.id). Dipakai project yang bukan `scShared` (project tertaut memakai
   * scSync.baseResults) untuk menentukan apakah status TC berbeda dari yang terkirim. TC yang tidak
   * ada di sini dianggap belum pernah terkirim (null). Data lama tidak memilikinya.
   */
  sentResults?: Record<string, RunResult | null>;
  /**
   * Opsional (Phase 11 Part 2 task 20.1). Kode bagikan 6 digit milik Pembuat, hanya disimpan di HP Pembuat.
   * Di Confluence hanya hash berbumbu yang tersimpan, jadi kode asli tidak bisa dipulihkan dari halaman.
   * Project tertaut tidak memilikinya. Data lama tidak memilikinya dan nilai yang bukan 6 digit dibuang saat dimuat.
   */
  shareCode?: string;
  /**
   * Opsional (Phase 11 Part 2 task 21.1, Requirement 13.4). Cache daftar collaborator dan pengubah SC Page dari
   * halaman Confluence. Ditulis hanya bila isinya berubah. Data lama tidak memilikinya; isi yang rusak dibuang saat dimuat.
   */
  collaborators?: ProjectCollaborator[];
  /** Opsional. ISO 8601, kapan cache collaborator terakhir berubah. */
  scCollabSyncedAt?: string;
  /** Opsional. Pengubah terakhir halaman SC. */
  scLastEditor?: ScLastEditor;
  /** Opsional. Perubahan oleh pengubah yang tidak dikenal ("Lainnya"). */
  scOtherEdits?: ScOtherEdits;
};

export type ScenarioTestCase = {
  id: string;
  projectId: string;
  jiraKey?: string; // optional; link Jira (https://...?/browse/KEY), trimmed; kunci lama Phase 4 masih dibaca; omitted (never undefined) when blank
  functionName: string; // "Function", non-blank
  name: string; // "Nama test case" (Scenario)
  testData: string; // may be empty
  steps: string[]; // at least one non-blank step
  expectedResult: string;
  order: number; // contiguous 1..N per project
  sourceId?: string; // Test Scenario ID dari sumber impor; bukan ID aplikasi, bukan jiraKey
  scenarioType?: ScenarioType; // Jenis Scenario dari sumber impor; kosong bila tidak dikenali
};

/** Info perangkat yang tercatat otomatis saat evidence diambil. */
export type DeviceInfo = {
  manufacturer: string | null; // mis. "Xiaomi"
  model: string | null; // mis. "2201117TY"
  osName: string | null; // mis. "Android"
  osVersion: string | null; // mis. "13"
  appName?: string; // aplikasi produk yang diuji, mis. "BRImo"
  appVersion?: string; // diisi tester; tidak bisa dibaca otomatis dari Expo Go
};

export type EvidenceItem = {
  id: string;
  testCaseId: string; // ScenarioTestCase.id
  type: 'image' | 'video';
  uri: string; // file in documentDirectory/evidence/
  device: string; // a label of DEVICE_LABELS (Android, iOS, Huawei), re-taggable before confirmation
  capturedAt: string; // ISO 8601
  source?: 'manual' | 'overlay'; // kosong dianggap manual (Phase 4)
  partial?: boolean; // true hanya untuk video parsial dari overlay
  deviceInfo?: DeviceInfo; // kosong untuk evidence lama
  annotatedFrom?: string; // id evidence asli bila ini salinan yang sudah ditandai (coretan/shape)
};

export type RunTestCaseResult = {
  scenarioTestCaseId: string;
  result: RunResult | null;
  evidence: EvidenceItem[];
  /**
   * Opsional (Phase 13 Part 2, Requirement 85.1). ISO 8601, kapan status atau evidence TC ini terakhir diubah di HP
   * ini. Data lama tidak memilikinya; nilai rusak dibuang saat dimuat tanpa menolak state (STATE_VERSION tetap 2).
   */
  updatedAt?: string;
  /** Opsional. Siapa yang terakhir mengubah (PN dan nama tampilan bila diketahui). */
  updatedBy?: { pn: string; name: string | null };
};

export type RunTester = { personalNumber: string; displayName: string | null };

export type ProjectRun = {
  id: string;
  projectId: string;
  title: string;
  productId: string;
  finishedAt: string; // ISO 8601, when "Selesai" was tapped
  confirmedAt: string; // ISO 8601, when "Hasil sesuai" was tapped
  testerPersonalNumber: string;
  testerDisplayName: string | null;
  results: RunTestCaseResult[]; // ordered by test case order
  pass: number;
  fail: number;
  blocked: number;
  total: number;
  confluence: ConfluenceState;
};

export type ProjectInput = {
  title: string;
  productId: string;
  mode: ProjectMode | null;
  frdText: string;
  trdText: string;
  confluenceFolderUrl: string;
  /** Opsional. Key epic Jira (contoh SQABRIMO26-8976), sudah diambil dari link. Data lama tidak memakainya. */
  jiraEpicKey?: string;
  /** Opsional (Phase 12). Key Jira Task; key tidak kosong yang tidak valid menjadi galat `jiraTaskKey`. */
  jiraTaskKey?: string;
  /** Opsional (Phase 12). Judul issue Jira Task; dipangkas dan hanya disimpan bersama key yang valid. */
  jiraTaskTitle?: string;
};

export type ScenarioTestCaseInput = {
  jiraKey: string;
  functionName: string;
  name: string;
  testData: string;
  steps: string[];
  expectedResult: string;
};
