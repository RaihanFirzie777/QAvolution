// Phase 10 Part 3 (revisi) task 21.1: field form tiket yang dipakai bersama form buat dan form edit
// (Requirement 17.2, 21.1). Komponen terkontrol. Urutan mode 'create': [slot Task SIT], Summary, Priority,
// Squad, Demand, Working Months, Assignee, [slot Attachment], Description. Task SIT hanya ada di mode 'create'.
// Slot Attachment dimiliki pemanggil dan dirender di kedua mode (Req 39.1: form Update).
import React from 'react';
import { View } from 'react-native';
import {
  DEFECT_DEMAND_OPTIONS,
  DEFECT_WORKING_MONTHS,
  DEFECT_SQUADS,
} from '../../constants/defectJira';
import { useI18n } from '../../i18n/I18nProvider';
import type { JiraClient } from '../../services/jiraClient';
import { priorityChoices, showPriorityAsChips } from '../../utils/defectChoices';
import { SUMMARY_MAX } from '../../utils/defectDraft';
import { defaultTicketConfig, type TicketConfig, type TicketForm } from '../../utils/defectTicket';
import { fieldNoteText, missingFieldNotes } from '../../utils/defectTicketFlow';
import { Chip, Field, Input } from '../ui';
import AssigneePicker from './AssigneePicker';
import SelectField from './SelectField';

/** Bagian form yang dikelola komponen ini. */
export type TicketFieldsValue = Pick<
  TicketForm,
  'summary' | 'priority' | 'squad' | 'demand' | 'workingMonths' | 'assigneePn' | 'assigneeName' | 'description'
>;

export type DefectTicketFieldsProps = {
  mode: 'create' | 'edit';
  value: TicketFieldsValue;
  onChange: (patch: Partial<TicketFieldsValue>) => void;
  disabled?: boolean;
  /** Config hasil penemuan; null bila belum ada (opsi Priority memakai bawaan, tanpa catatan field). */
  config: TicketConfig | null;
  assigneeClient: Pick<JiraClient, 'searchUsers'> | null;
  /** Hanya mode 'create': Link Task SIT, di atas Summary. */
  sitSlot?: React.ReactNode;
  /** Attachment, di antara Assignee dan Description (mode 'create' dan 'edit', Req 39.1). */
  attachmentSlot?: React.ReactNode;
};

/** Urutan field per mode (dipakai tes untuk memastikan Demand dan Working Months tepat setelah Squad). */
export const TICKET_FIELD_ORDER: Record<'create' | 'edit', readonly string[]> = {
  create: ['sit', 'summary', 'priority', 'squad', 'demand', 'workingMonths', 'assignee', 'attachment', 'description'],
  edit: ['summary', 'priority', 'squad', 'demand', 'workingMonths', 'assignee', 'attachment', 'description'],
};

export default function DefectTicketFields({
  mode,
  value,
  onChange,
  disabled = false,
  config,
  assigneeClient,
  sitSlot,
  attachmentSlot,
}: DefectTicketFieldsProps) {
  const { t } = useI18n();
  // Nama Priority Jira; nilai terpilih yang tak ada di daftar (mis. tiket lama) ikut ditampilkan.
  const priorityNames = priorityChoices([
    ...(config ?? defaultTicketConfig()).priorityNames,
    ...(value.priority.trim() !== '' ? [value.priority] : []),
  ]);
  const notes = missingFieldNotes(config);
  const noteLabels = {
    notFound: t('defect.ticket.field.notFound'),
    nearNames: (names: string) => t('defect.ticket.field.nearNames', { names }),
  };
  const demandNote = fieldNoteText(notes.demand, config?.demandNearNames, noteLabels);
  const monthsNote = fieldNoteText(notes.workingMonths, undefined, noteLabels);
  const demandOptions = DEFECT_DEMAND_OPTIONS.map((o) => ({ value: o, label: o }));
  const monthOptions = DEFECT_WORKING_MONTHS.map((o) => ({ value: o, label: o }));
  const create = mode === 'create';

  return (
    <View style={{ gap: 16 }}>
      {create ? sitSlot : null}

      <Field label={t('defect.ticket.summary.label')} hint={`${value.summary.length}/${SUMMARY_MAX}`}>
        <Input
          value={value.summary}
          onChangeText={(v) => onChange({ summary: v })}
          placeholder={t('defect.ticket.summary.placeholder')}
          maxLength={SUMMARY_MAX}
          editable={!disabled}
          accessibilityLabel={t('defect.ticket.summary.label')}
        />
      </Field>

      <Field label={t('defect.ticket.priority.label')}>
        {showPriorityAsChips(priorityNames.length) ? (
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {priorityNames.map((name) => (
              <Chip
                key={name}
                label={name}
                selected={value.priority === name}
                disabled={disabled}
                onPress={() => onChange({ priority: name })}
              />
            ))}
          </View>
        ) : (
          <SelectField
            label={t('defect.ticket.priority.label')}
            value={value.priority}
            options={priorityNames.map((name) => ({ value: name, label: name }))}
            onChange={(v) => onChange({ priority: v })}
            disabled={disabled}
            placeholder={t('defect.ticket.select.placeholder')}
          />
        )}
      </Field>

      <Field label={t('defect.ticket.squad.label')}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DEFECT_SQUADS.map((s) => (
            <Chip
              key={s}
              label={s}
              selected={value.squad === s}
              disabled={disabled}
              onPress={() => onChange({ squad: s })}
            />
          ))}
        </View>
      </Field>

      <Field label={t('defect.ticket.demand.label')}>
        <SelectField
          label={t('defect.ticket.demand.label')}
          value={value.demand}
          options={demandOptions}
          onChange={(v) => onChange({ demand: v })}
          disabled={disabled}
          placeholder={t('defect.ticket.select.placeholder')}
          note={demandNote ?? undefined}
        />
      </Field>

      <Field label={t('defect.ticket.workingMonths.label')}>
        <SelectField
          label={t('defect.ticket.workingMonths.label')}
          value={value.workingMonths}
          options={monthOptions}
          onChange={(v) => onChange({ workingMonths: v })}
          disabled={disabled}
          placeholder={t('defect.ticket.select.placeholder')}
          note={monthsNote ?? undefined}
        />
      </Field>

      <AssigneePicker
        client={assigneeClient}
        value={value.assigneePn !== null ? { pn: value.assigneePn, name: value.assigneeName ?? value.assigneePn } : null}
        onChange={(v) => onChange({ assigneePn: v?.pn ?? null, assigneeName: v?.name ?? null })}
        disabled={disabled}
      />

      {attachmentSlot}

      <Field label={t('defect.ticket.description.label')}>
        <Input
          value={value.description}
          onChangeText={(v) => onChange({ description: v })}
          placeholder={t('defect.ticket.description.placeholder')}
          multiline
          multilineMinHeight={140}
          editable={!disabled}
          accessibilityLabel={t('defect.ticket.description.label')}
        />
      </Field>
    </View>
  );
}
