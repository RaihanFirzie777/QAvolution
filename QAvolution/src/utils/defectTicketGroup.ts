// Phase 10 Part 3 (revisi): menaruh tiket yang baru dibuat ke Defect_Group per Task SIT (Requirement 17.12).
// Murni: masukan tidak diubah, tanpa React, tanpa jaringan.
import type { DefectDraft } from './defectDraft';
import { nextDefectId } from './defectDraft';
import { newGroup, type DefectGroup } from './defectGroup';

export type TicketSit = { key: string; title: string };
export type CreatedTicket = {
  jiraKey: string;
  summary: string;
  description?: string;
  priority?: string;
  assigneePn?: string | null;
  attachmentFailed?: boolean;
};

const sameKey = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();

/**
 * Menambah satu defect ber-key ke kelompok milik Task SIT (dibuat bila belum ada, sumber 'manual').
 * Idempoten: jiraKey yang sudah ada di kelompok itu tidak ditambah lagi. Defect lain tidak disentuh.
 */
export function attachTicketToGroup(
  groups: readonly DefectGroup[],
  sit: TicketSit,
  ticket: CreatedTicket,
  now: string,
  newId: () => string,
  today: string,
): { groups: DefectGroup[]; groupId: string } {
  const index = groups.findIndex((g) => sameKey(g.sitTaskKey, sit.key));
  const existing = index >= 0 ? groups[index] : null;

  if (existing && existing.defects.some((d) => d.jiraKey !== null && sameKey(d.jiraKey, ticket.jiraKey))) {
    return { groups: groups.slice(), groupId: existing.id };
  }

  const base =
    existing ??
    newGroup({
      id: newId(),
      title: sit.title.trim() !== '' ? sit.title : sit.key,
      sitTaskKey: sit.key,
      sitTaskTitle: sit.title,
      source: 'manual',
      defects: [],
      now,
    });

  const draft: DefectDraft = {
    defectId: nextDefectId(base.defects),
    detectedDate: today,
    closedDate: null,
    description: ticket.summary,
    assigneePn: (ticket.assigneePn ?? '').trim(),
    severity: '3-Medium',
    screenshotUri: null,
    ...(ticket.attachmentFailed ? { attachmentNote: 'Lampiran gagal diunggah' } : {}),
    jiraKey: ticket.jiraKey.trim(),
    jiraStatus: null,
    createdAt: now,
  };

  const updated: DefectGroup = {
    ...base,
    updatedAt: now,
    defects: [...base.defects.map((d) => ({ ...d })), draft],
  };
  const next = groups.map((g) => ({ ...g, defects: g.defects.map((d) => ({ ...d })) }));
  if (index >= 0) next[index] = updated;
  else next.push(updated);
  return { groups: next, groupId: updated.id };
}
