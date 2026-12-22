// Phase 10 Part 3: konfigurasi Jira untuk Defect Tracker (Requirement 2).
// Diisi user. Tanpa PAT dan tanpa data rahasia. Project key sengaja tidak ada di sini:
// diambil dari key SIT_Task tiap project (bagian sebelum tanda "-").
import type { Severity } from '../utils/defectDraft';

/**
 * Filter JQL tambahan opsional, digabung dengan AND ke JQL cakupan project.
 * Kosong berarti tanpa filter tambahan. Contoh: 'status != Cancelled'.
 */
export const DEFECT_LIST_JQL = '';

/** Nama tipe issue untuk tiket defect (sub-task di bawah Task SIT). */
export const DEFECT_ISSUE_TYPE_NAME = 'Defect Task';

/**
 * Severity ke nama Priority di Jira Anda. Isi sesuai daftar Priority Jira, mis.
 * '1-Critical': 'Highest'. Nilai kosong berarti belum diisi dan tiket tidak dikirim.
 */
export const DEFECT_PRIORITY_MAP: Record<Severity, string> = {
  '1-Critical': '',
  '2-High': '',
  '3-Medium': '',
  '4-Low': '',
};

/**
 * Field wajib tambahan (ID field ke nilai) seperti Squad atau Sprint.
 * Cari ID field di Jira (mis. customfield_10001) lalu isi, contoh:
 * { customfield_10001: { value: 'Squad A' } }. Kosong bila tidak ada.
 */
export const DEFECT_EXTRA_FIELDS: Record<string, unknown> = {};

/** Label prioritas yang tampil di form satu tiket (Requirement 17.5). */
export type DefectPriorityLabel = 'Highest' | 'Critical' | 'Medium' | 'Low';

/**
 * Opsi prioritas form tiket, berurutan. `jiraName` adalah nama Priority persis di Jira
 * Anda dan sengaja kosong sampai diisi (tiket tidak dikirim bila kosong). Cari namanya
 * lewat GET <base-url>/rest/api/2/priority (pakai kolom "name"), mis.
 * 'Medium Effort - Medium Value'. Jangan menaruh token atau data rahasia di sini.
 */
export const DEFECT_PRIORITY_OPTIONS: readonly { label: DefectPriorityLabel; jiraName: string }[] = [
  { label: 'Highest', jiraName: '' },
  { label: 'Critical', jiraName: '' },
  { label: 'Medium', jiraName: '' },
  { label: 'Low', jiraName: '' },
];

/** Prioritas terpilih bawaan di form tiket. */
export const DEFECT_PRIORITY_DEFAULT: DefectPriorityLabel = 'Medium';

/** Daftar squad pilihan di form tiket (Requirement 17.6). */
export const DEFECT_SQUADS = ['Ace', 'Dawn', 'Crepes', 'Loki', 'Evos'] as const;
export type DefectSquad = (typeof DEFECT_SQUADS)[number];

/** Squad terpilih bawaan. */
export const DEFECT_SQUAD_DEFAULT: DefectSquad = 'Dawn';

/**
 * ID field Jira untuk "Squad BRImo", mis. 'customfield_12345'. Kosong sampai diisi.
 * Cari lewat GET <base-url>/rest/api/2/field, lalu ambil "id" dari entri yang
 * "name"-nya "Squad BRImo". Tanpa token atau data rahasia di sini.
 */
export const DEFECT_SQUAD_FIELD_ID = '';

/** Pilihan "Demand Metodologi Pengembangan" di form tiket (Requirement 21). */
export const DEFECT_DEMAND_OPTIONS = ['None', 'Agile', 'Waterfall', 'Main Waterfall + Agile', 'Surrounding Agile'] as const;
export type DefectDemand = (typeof DEFECT_DEMAND_OPTIONS)[number];

/** Demand bawaan. 'None' berarti field tidak dikirim saat membuat tiket. */
export const DEFECT_DEMAND_DEFAULT: DefectDemand = 'None';

/** Pilihan Working Months (nilai Jira persis, mis. '12-Dec'). */
export const DEFECT_WORKING_MONTHS = [
  '1-Jan',
  '2-Feb',
  '3-Mar',
  '4-Apr',
  '5-May',
  '6-Jun',
  '7-Jul',
  '8-Aug',
  '9-Sep',
  '10-Oct',
  '11-Nov',
  '12-Dec',
] as const;
export type DefectWorkingMonth = (typeof DEFECT_WORKING_MONTHS)[number];

/**
 * ID field Jira untuk "Demand Metodologi Pengembangan", mis. 'customfield_12345'. Kosong sampai diisi
 * (kosong berarti dicari otomatis berdasarkan nama). Cari lewat GET <base-url>/rest/api/2/field, ambil
 * "id" dari entri yang "name"-nya "Demand Metodologi Pengembangan". Tanpa token atau data rahasia.
 */
export const DEFECT_DEMAND_FIELD_ID = '';

/**
 * ID field Jira untuk "Working Months". Kosong sampai diisi (kosong berarti dicari otomatis berdasarkan
 * nama "Working Months", lalu memakai cadangan di bawah). Cara mengisi sama seperti Demand.
 */
export const DEFECT_WORKING_MONTHS_FIELD_ID = '';

/**
 * ID cadangan field Working Months. Nilai sama dengan JIRA_WORKING_MONTHS_FIELD di services/jiraClient.ts
 * (Phase 9, test case). Disalin di sini agar utils murni tidak mengimpor klien Jira.
 */
export const DEFECT_WORKING_MONTHS_FALLBACK_FIELD_ID = 'customfield_11904';

export const DEFECT_JIRA_CONFIG = {
  listJql: DEFECT_LIST_JQL,
  issueTypeName: DEFECT_ISSUE_TYPE_NAME,
  priorityMap: DEFECT_PRIORITY_MAP,
  extraFields: DEFECT_EXTRA_FIELDS,
} as const;
