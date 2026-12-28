// Phase 10 (task 35.3, Requirement 36, 37): isi halaman draft pada DefectTicketModal.
// Tampilan saja: field Jira Task Link + Check, Add Defect Ticket, DraftTicketTable, Create Ticket Jira dengan
// progres, dan Cancel. State, validasi Jira Task, dan pembuatan batch dimiliki DefectTicketModal.
// Phase 12 (task 55.5, Requirement 55): Pilihan_Jira_Task tepat di atas field Jira Task Link.
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Button, Card, Field, Input, Notice, Txt } from '../ui';
import CopyLinkButton from '../CopyLinkButton';
import DraftTicketTable from './DraftTicketTable';
import JiraTaskPicker from './JiraTaskPicker';
import { useI18n } from '../../i18n/I18nProvider';
import { canShowCopyIcon } from '../../store/scenarioJira';
import type { ProjectTaskOption } from '../../utils/defectScope';
import type { TicketConfigState } from '../../utils/defectTicket';
import type { TicketAction } from '../../utils/defectTableActions';
import type { TicketDraftItem } from '../../utils/ticketDraft';
import { jiraBrowseUrl } from './defectTone';

export type DefectDraftPageProps = {
  taskInput: string;
  onTaskInputChange: (value: string) => void;
  onCheck: () => void;
  /** Pilihan_Jira_Task (Req 55): project Produk_Aktif yang punya Jira_Task; kosong berarti picker disembunyikan. */
  taskOptions: readonly ProjectTaskOption[];
  /** Opsi dipilih: modal mengisi field Jira Task Link dengan key itu lalu menjalankan pemeriksaan seperti Check. */
  onPickTask: (key: string) => void;
  onTaskBlur: () => void;
  checking: boolean;
  taskErrorKey: string | null;
  /** Jira Task terverifikasi, null bila belum. */
  task: { key: string; title: string } | null;
  /** Field Jira Task Link hanya-baca dengan ikon salin (Req 36.8). */
  locked: boolean;
  copyError: boolean;
  onCopyLink: () => void;
  busy: boolean;
  canAdd: boolean;
  onAdd: () => void;
  drafts: TicketDraftItem[];
  onDraftAction: (item: TicketDraftItem, action: TicketAction) => void;
  skipped: number;
  configState: TicketConfigState;
  configErrorKey: string | null;
  onRetryConfig: () => void;
  canCreate: boolean;
  /** Teks petunjuk saat Create Ticket Jira nonaktif, null bila tidak ada. */
  hint: string | null;
  /** Teks progres selama pembuatan, null bila tidak berjalan. */
  progressText: string | null;
  /** Notice galat batch (sudah diterjemahkan), null bila tidak ada. */
  failureText: string | null;
  onCreate: () => void;
  onCancel: () => void;
};

export default function DefectDraftPage(p: DefectDraftPageProps) {
  const { t } = useI18n();
  const url = p.task !== null ? jiraBrowseUrl(p.task.key) : '';

  return (
    <View style={{ gap: 16 }}>
      <Card style={{ gap: 12 }}>
        <JiraTaskPicker options={p.taskOptions} disabled={p.task !== null || p.busy} onPick={p.onPickTask} />
        <Field label={t('defect.ticket.sit.label')} error={p.taskErrorKey !== null ? t(p.taskErrorKey) : null}>
          {p.locked && p.task !== null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ flex: 1 }}>
                <Input
                  value={url}
                  editable={false}
                  autoCapitalize="none"
                  autoCorrect={false}
                  accessibilityLabel={t('defect.ticket.sit.label')}
                />
              </View>
              {canShowCopyIcon(url) ? <CopyLinkButton label={t('defect.ticket.copyLink')} onPress={p.onCopyLink} /> : null}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Input
                  value={p.taskInput}
                  onChangeText={p.onTaskInputChange}
                  onBlur={p.onTaskBlur}
                  placeholder={t('defect.ticket.sit.placeholder')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!p.busy}
                  invalid={p.taskErrorKey !== null}
                  accessibilityLabel={t('defect.ticket.sit.label')}
                />
              </View>
              <Button
                label={t('defect.ticket.sit.check')}
                variant="secondary"
                size="sm"
                loading={p.checking}
                loadingLabel={t('defect.ticket.sit.checking')}
                disabled={p.busy}
                onPress={p.onCheck}
              />
            </View>
          )}
        </Field>
        {p.copyError ? <Notice tone="danger" text={t('defect.ticket.copyFailed')} /> : null}
        {p.task !== null ? (
          <Notice
            tone="ok"
            icon="checkmark-circle"
            text={t('defect.ticket.sit.valid', { key: p.task.key, title: p.task.title })}
          />
        ) : null}
        {p.task !== null ? (
          <Button
            label={t('defect.draft.addTicket')}
            icon="add-circle-outline"
            variant="secondary"
            disabled={!p.canAdd}
            onPress={p.onAdd}
          />
        ) : null}
      </Card>

      {p.skipped > 0 ? <Notice tone="warn" icon="information-circle-outline" text={t('defect.draft.skipped', { n: p.skipped })} /> : null}

      <DraftTicketTable drafts={p.drafts} onAction={p.onDraftAction} actionsDisabled={p.busy} />

      {p.configState === 'loading' ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator size="small" />
          <Txt variant="small">{t('defect.ticket.config.loading')}</Txt>
        </View>
      ) : null}
      {p.configState === 'error' && p.configErrorKey !== null ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          <Notice tone="danger" icon="alert-circle-outline" text={t(p.configErrorKey)} />
          <Button
            label={t('defect.ticket.config.retry')}
            variant="secondary"
            size="sm"
            disabled={p.busy}
            onPress={p.onRetryConfig}
          />
        </View>
      ) : null}

      {p.failureText !== null ? (
        <View accessibilityLiveRegion="polite">
          <Notice tone="danger" icon="alert-circle-outline" text={p.failureText} />
        </View>
      ) : null}

      {p.progressText !== null ? (
        <View accessibilityLiveRegion="polite">
          <Txt variant="small">{p.progressText}</Txt>
        </View>
      ) : null}
      {p.hint !== null && !p.canCreate && p.progressText === null ? <Txt variant="small">{p.hint}</Txt> : null}

      <Button
        label={t('defect.draft.createAll')}
        onPress={p.onCreate}
        disabled={!p.canCreate}
        loading={p.busy}
        loadingLabel={p.progressText ?? undefined}
      />
      <Button label={t('defect.draft.cancel')} variant="secondary" disabled={p.busy} onPress={p.onCancel} />
    </View>
  );
}
