// Phase 10 Part 3 (revisi) task 21.1: tes sumber ringan untuk DefectTicketFields.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectTicketFields.tsx'), 'utf8');
const modal = fs.readFileSync(path.join(SRC, 'components/defect/DraftTicketFormModal.tsx'), 'utf8');

/** Urutan kemunculan penanda di sumber. */
function order(text: string, markers: string[]): number[] {
  return markers.map((m) => text.indexOf(m));
}

describe('DefectTicketFields', () => {
  it('every defect.* key literal used exists in id and en', () => {
    const used = new Set([...src.matchAll(/'(defect\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(8);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('renders Demand and Working Months as SelectField right after Squad and before Assignee', () => {
    const [summary, priority, squad, demand, months, assignee, description] = order(src, [
      "'defect.ticket.summary.label'",
      "'defect.ticket.priority.label'",
      "'defect.ticket.squad.label'",
      "'defect.ticket.demand.label'",
      "'defect.ticket.workingMonths.label'",
      '<AssigneePicker',
      "'defect.ticket.description.label'",
    ]);
    const seq = [summary, priority, squad, demand, months, assignee, description];
    expect(seq.every((i) => i >= 0)).toBe(true);
    expect([...seq].sort((a, b) => a - b)).toEqual(seq);
    // Demand, Working Months, dan Priority (dropdown bila pilihan lebih dari 5).
    expect((src.match(/<SelectField\b/g) ?? []).length).toBe(3);
  });

  it('Priority: satu daftar dari priorityChoices, chip bila <= 5 pilihan, selain itu SelectField', () => {
    expect(src).toContain('priorityChoices([');
    expect(src).toContain('...(config ?? defaultTicketConfig()).priorityNames');
    expect(src).toContain('...(value.priority.trim() !== \'\' ? [value.priority] : [])');
    expect(src).toContain('showPriorityAsChips(priorityNames.length)');
    expect(src.indexOf('showPriorityAsChips(')).toBeLessThan(src.indexOf('<Chip'));
    expect(src).toContain("onChange={(v) => onChange({ priority: v })}");
  });

  it('create mode places the Task SIT slot first and the Attachment slot between Assignee and Description', () => {
    const [sit, summary, assignee, attachment, description] = order(src, [
      '{create ? sitSlot : null}',
      "'defect.ticket.summary.label'",
      '<AssigneePicker',
      '{attachmentSlot}',
      "'defect.ticket.description.label'",
    ]);
    const seq = [sit, summary, assignee, attachment, description];
    expect(seq.every((i) => i >= 0)).toBe(true);
    expect([...seq].sort((a, b) => a - b)).toEqual(seq);
  });

  it('edit mode hides Task SIT but renders the Attachment slot in both modes (Req 39.1)', () => {
    expect(src).toMatch(/mode: 'create' \| 'edit'/);
    expect(src).toMatch(/const create = mode === 'create'/);
    expect(src).toMatch(/\{create \? sitSlot : null\}/);
    expect(src).toMatch(/\{attachmentSlot\}/);
    expect(src).not.toMatch(/create \? attachmentSlot/);
  });

  it('shows the not-found note from missingFieldNotes under Demand and Working Months', () => {
    expect(src).toMatch(/missingFieldNotes\(config\)/);
    expect(src).toMatch(/fieldNoteText\(notes\.demand, config\?\.demandNearNames, noteLabels\)/);
    expect(src).toMatch(/fieldNoteText\(notes\.workingMonths, undefined, noteLabels\)/);
    expect(src).toMatch(/t\('defect\.ticket\.field\.notFound'\)/);
    expect(src).toMatch(/t\('defect\.ticket\.field\.nearNames', \{ names \}\)/);
  });

  it('nearNames text is identical in id and en and has no SIT word (Req 27.3)', () => {
    expect(DICT.id['defect.ticket.field.nearNames']).toContain('{names}');
    expect(DICT.en['defect.ticket.field.nearNames']).toBe(DICT.id['defect.ticket.field.nearNames']);
    expect(DICT.id['defect.ticket.field.nearNames']).not.toMatch(/\bSIT\b/i);
  });

  it('Assignee is required in edit and create (same shared component, Req 28)', () => {
    expect(src).toMatch(/<AssigneePicker/);
    expect(DICT.id['defect.ticket.assignee.required']).toBe('Assignee wajib diisi');
    expect(DICT.en['defect.ticket.assignee.required']).toBe('Assignee is required');
  });

  it('is controlled: changes go through onChange(patch) and no local form state', () => {
    expect(src).toMatch(/onChange: \(patch: Partial<TicketFieldsValue>\) => void/);
    expect(src).not.toMatch(/useState/);
  });

  it('DraftTicketFormModal (the draft form of DefectTicketModal) uses the shared fields component with attachments', () => {
    expect(modal).toMatch(/<DefectTicketFields/);
    expect(modal).toMatch(/mode="create"/);
    expect(modal).not.toMatch(/sitSlot=/);
    expect(modal).toMatch(/attachmentSlot=\{attachmentSlot\}/);
    expect(modal).not.toMatch(/<AssigneePicker/);
    expect(modal).not.toMatch(/DEFECT_SQUADS/);
  });
});
