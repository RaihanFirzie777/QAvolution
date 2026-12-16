// Phase 10 (task 36.1, Requirement 38.4): hasil impor CSV atau spreadsheet menjadi draft tiket.
// Murni: tanpa React, tanpa import native, tanpa jaringan. Tidak mengubah masukan.
import type { ImportedDefect } from './defectImport';
import { SUMMARY_MAX, type Severity } from './defectDraft';
import { isValidPn } from './defectGroup';
import { newDraftItem, type TicketDraftItem } from './ticketDraft';

export type ImportedToDraftsOptions = {
  /** Nama Priority dari Jira; kosong berarti label pemetaan dipakai apa adanya. */
  priorityNames: readonly string[];
  /** Pembuat id unik, dipanggil satu kali per draft. */
  idFactory: () => string;
  today?: Date;
  /** Dicadangkan: Defect ID sumber selalu disimpan di `sourceId`, tidak pernah ditambahkan ke Description. */
  descriptionPrefixSourceId?: false;
};

const SEVERITY_LABEL: Record<Severity, string> = {
  '1-Critical': 'Critical',
  '2-High': 'Highest',
  '3-Medium': 'Medium',
  '4-Low': 'Low',
};

/** Label Priority untuk Severity; Severity tidak dikenal menjadi 'Medium'. */
export function severityToPriorityLabel(severity: string): string {
  return (SEVERITY_LABEL as Record<string, string | undefined>)[severity] ?? 'Medium';
}

/**
 * Mencocokkan label ke nama Priority Jira: nama yang sama persis (tanpa peka huruf besar), bila tidak ada
 * satu-satunya nama yang diawali label, bila tidak ada label apa adanya.
 */
export function matchPriorityName(label: string, names: readonly string[]): string {
  const want = label.trim().toLowerCase();
  const list = names.filter((n) => typeof n === 'string' && n.trim() !== '');
  const exact = list.find((n) => n.trim().toLowerCase() === want);
  if (exact !== undefined) return exact;
  const prefixed = list.filter((n) => n.trim().toLowerCase().startsWith(want));
  if (prefixed.length === 1) return prefixed[0];
  return label;
}

/** Baris tak kosong pertama dari Descriptions, di-trim dan dipotong sampai SUMMARY_MAX. */
export function summaryFromDescription(description: string): string {
  const line = description.split(/\r\n|\r|\n/).find((l) => l.trim() !== '') ?? '';
  return line.trim().slice(0, SUMMARY_MAX).trim();
}

function isHttpUrl(url: string | null): url is string {
  return typeof url === 'string' && /^https?:\/\/\S+$/i.test(url.trim());
}

/** Memetakan baris impor menjadi draft tiket (Requirement 38.4). Baris dengan Descriptions kosong dilewati. */
export function importedToDrafts(
  imported: readonly ImportedDefect[],
  opts: ImportedToDraftsOptions,
): { drafts: TicketDraftItem[] } {
  const drafts: TicketDraftItem[] = [];
  for (const row of imported) {
    const description = row.description;
    if (description.trim() === '') continue;
    const assigned = row.assigneePn.trim();
    const pnValid = isValidPn(assigned);
    drafts.push(
      newDraftItem({
        id: opts.idFactory(),
        priority: matchPriorityName(severityToPriorityLabel(row.severity), opts.priorityNames),
        today: opts.today,
        patch: {
          summary: summaryFromDescription(description),
          description,
          assigneePn: pnValid ? assigned : null,
          assigneeName: null,
          attachmentUrl: isHttpUrl(row.screenshotUrl) ? row.screenshotUrl.trim() : null,
          sourceId: row.defectId,
          note: !pnValid && assigned !== '' ? `Assigned to di sheet: ${assigned}` : null,
        },
      }),
    );
  }
  return { drafts };
}
