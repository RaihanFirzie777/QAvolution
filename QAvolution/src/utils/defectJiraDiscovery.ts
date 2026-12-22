// Phase 10 Part 3 (revisi, task 19.1): penemuan otomatis ID field Squad dan daftar nama Priority dari Jira
// (Requirement 17.14, 17.14a, 17.14b). Murni: tanpa React, tanpa jaringan. Nilai eksplisit di
// constants/defectJira.ts selalu diutamakan.
import { DEFECT_WORKING_MONTHS_FALLBACK_FIELD_ID } from '../constants/defectJira';
import type { ConfluenceError } from '../services/confluence';
import { JIRA_CLIENT_MESSAGES } from '../services/jiraClient';
import { priorityChoices } from './defectChoices';
import type { TicketConfig } from './defectTicket';

type Named = { id: string; name: string; clauseNames?: readonly string[] };

const DEMAND_CANDIDATES = [
  'Demand Metodologi Pengembangan',
  'Development Methodology Demand',
  'Demand Methodology',
  'Metodologi Pengembangan',
];
const WORKING_MONTHS_FIELD_NAME = 'Working Months';

const norm = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Huruf kecil, hanya a-z0-9 (spasi, tanda baca, dan aksen sederhana dibuang). */
export function normalizeFieldName(s: string): string {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Nama field dan clauseNames (string saja) yang sudah dinormalisasi. */
function fieldKeys(f: Named): string[] {
  const keys = [normalizeFieldName(f.name)];
  if (Array.isArray(f.clauseNames)) {
    for (const c of f.clauseNames) if (typeof c === 'string') keys.push(normalizeFieldName(c));
  }
  return keys;
}

/** ID field Squad: nilai eksplisit, lalu nama persis "squad brimo", lalu nama memuat "squad", lalu null. */
export function findSquadFieldId(fields: readonly Named[], configured: string): string | null {
  const explicit = configured.trim();
  if (explicit !== '') return explicit;
  const exact = fields.find((f) => norm(f.name) === 'squad brimo');
  if (exact) return exact.id;
  const partial = fields.find((f) => norm(f.name).includes('squad'));
  return partial ? partial.id : null;
}

/**
 * ID field berdasarkan nama persis (tanpa peka huruf besar, spasi dirapikan): nilai eksplisit (di-trim),
 * lalu field bernama sama persis, lalu `fallback` (bila diberikan), selain itu null.
 */
export function findNamedFieldId(
  fields: readonly Named[],
  targetName: string,
  configured: string,
  fallback?: string,
): string | null {
  const explicit = configured.trim();
  if (explicit !== '') return explicit;
  const key = normalizeFieldName(targetName);
  const exact = key === '' ? undefined : fields.find((f) => fieldKeys(f).includes(key));
  if (exact) return exact.id;
  if (fallback !== undefined && fallback.trim() !== '') return fallback.trim();
  return null;
}

/**
 * ID field Demand: nilai eksplisit, lalu kecocokan normalisasi persis dengan nama kandidat (name atau
 * clauseNames), lalu kecocokan longgar (memuat demand dan metodologi/methodology) bila tepat satu field.
 * Ambigu atau tidak ada: null (tidak menebak).
 */
export function findDemandFieldId(fields: readonly Named[], configured: string): string | null {
  const explicit = configured.trim();
  if (explicit !== '') return explicit;
  for (const cand of DEMAND_CANDIDATES) {
    const key = normalizeFieldName(cand);
    const hit = fields.find((f) => fieldKeys(f).includes(key));
    if (hit) return hit.id;
  }
  const loose = fields.filter((f) => {
    const n = normalizeFieldName(f.name);
    return n.includes('demand') && (n.includes('metodologi') || n.includes('methodology'));
  });
  return loose.length === 1 ? loose[0].id : null;
}

/** Nama field (name) mirip Demand, unik, urut stabil, maksimal max. */
export function nearFieldNames(fields: readonly Named[], max = 3): string[] {
  const out: string[] = [];
  for (const f of fields) {
    const n = normalizeFieldName(f.name);
    if (!(n.includes('demand') || n.includes('metodologi') || n.includes('methodology'))) continue;
    if (!out.includes(f.name)) out.push(f.name);
  }
  return out.sort().slice(0, Math.max(0, max));
}

export type ResolveTicketConfigResult =
  | { ok: true; config: TicketConfig }
  | { ok: false; reason: 'squadNotFound' | 'issueTypeMissing' };

/** Config tiket utuh dari hasil Jira. Gagal bila tipe issue kosong atau field Squad tidak ditemukan. */
export function resolveTicketConfig(
  fields: readonly Named[],
  priorities: readonly Named[],
  base: TicketConfig,
): ResolveTicketConfigResult {
  if (base.issueTypeName.trim() === '') return { ok: false, reason: 'issueTypeMissing' };
  const squadFieldId = findSquadFieldId(fields, base.squadFieldId);
  if (squadFieldId === null) return { ok: false, reason: 'squadNotFound' };
  // Priority: nama dari Jira apa adanya; daftar kosong memakai cadangan bawaan.
  const priorityNames = priorityChoices(priorities.map((p) => p.name));
  // Demand dan Working Months opsional: null bila tidak ditemukan, tidak menggagalkan penemuan.
  const demandFieldId = findDemandFieldId(fields, base.demandFieldId ?? '');
  const demandNearNames = demandFieldId === null ? nearFieldNames(fields) : [];
  const workingMonthsFieldId = findNamedFieldId(
    fields,
    WORKING_MONTHS_FIELD_NAME,
    base.workingMonthsFieldId ?? '',
    DEFECT_WORKING_MONTHS_FALLBACK_FIELD_ID,
  );
  return { ok: true, config: { ...base, squadFieldId, priorityNames, demandFieldId, workingMonthsFieldId, demandNearNames } };
}

export type ConfigErrorKey =
  | 'defect.ticket.config.squadNotFound'
  | 'defect.ticket.config.pat'
  | 'defect.ticket.config.network'
  | 'defect.ticket.config.failed';

/** Kunci i18n untuk kegagalan penemuan: alasan resolveTicketConfig atau galat klien Jira. */
export function configErrorKey(
  cause: 'squadNotFound' | 'issueTypeMissing' | ConfluenceError,
  message = '',
): ConfigErrorKey {
  if (cause === 'squadNotFound') return 'defect.ticket.config.squadNotFound';
  if (cause === 'issueTypeMissing') return 'defect.ticket.config.failed';
  if (message === JIRA_CLIENT_MESSAGES.patMissing) return 'defect.ticket.config.pat';
  if (cause.kind === 'network' || cause.kind === 'timeout') return 'defect.ticket.config.network';
  if (cause.kind === 'http' && (cause.status === 401 || cause.status === 403)) return 'defect.ticket.config.pat';
  return 'defect.ticket.config.failed';
}
