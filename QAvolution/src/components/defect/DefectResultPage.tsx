// Phase 10 (task 35.3, Requirement 37.5, 24, 30, 31): halaman hasil pembuatan tiket massal.
// Tampilan saja: field Jira Task Link bergaya SC Page (hanya-baca + ikon salin), tombol View Jira Task, peringatan
// lampiran gagal dengan "Coba unggah lagi", tabel tiket sesi dengan TicketActionHost, lalu Add More Tickets dan Done.
// State dan pemanggilan Jira dimiliki DefectTicketModal; notifikasi hijau dirender oleh modal.
import React from 'react';
import { View } from 'react-native';
import { Button, Field, Input, Notice, Txt } from '../ui';
import CopyLinkButton from '../CopyLinkButton';
import DefectIssueTable, { type DefectIssueLoader } from './DefectIssueTable';
import TicketActionHost from './TicketActionHost';
import { useI18n } from '../../i18n/I18nProvider';
import type { JiraFetchFn } from '../../services/jira';
import type { JiraClient, JiraLoadPat } from '../../services/jiraClient';
import { canShowCopyIcon } from '../../store/scenarioJira';
import { uniqueReasons, type FailedAttachment } from '../../utils/defectTicketFlow';
import { jiraBrowseUrl } from './defectTone';

export type DefectResultPageProps = {
  personalNumber: string;
  taskKey: string;
  client: Pick<JiraClient, 'deleteIssue'>;
  loadSessionTickets: DefectIssueLoader;
  tableRefresh: number;
  onTableChanged: () => void;
  onTicketDeleted: (key: string) => void;
  notify: (message: string) => void;
  /** Dilaporkan tiap render: True bila Hapus tiket sesi sedang berjalan (untuk mengabaikan back). */
  onHostBusy: (busy: boolean) => void;
  failedCount: number;
  failedAttachments: FailedAttachment[];
  retrying: boolean;
  busy: boolean;
  copyError: boolean;
  linkError: boolean;
  onCopyLink: () => void;
  onOpenTask: () => void;
  onRetryUploads: () => void;
  onAddMore: () => void;
  onDone: () => void;
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
};

export default function DefectResultPage({
  personalNumber,
  taskKey,
  client,
  loadSessionTickets,
  tableRefresh,
  onTableChanged,
  onTicketDeleted,
  notify,
  onHostBusy,
  failedCount,
  failedAttachments,
  retrying,
  busy,
  copyError,
  linkError,
  onCopyLink,
  onOpenTask,
  onRetryUploads,
  onAddMore,
  onDone,
  loadPat,
  fetchFn,
}: DefectResultPageProps) {
  const { t } = useI18n();
  const url = jiraBrowseUrl(taskKey);

  return (
    <View style={{ gap: 12 }} accessibilityLiveRegion="polite">
      <Field label={t('defect.ticket.taskLink.label')}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }}>
            <Input
              value={url}
              editable={false}
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel={t('defect.ticket.taskLink.label')}
            />
          </View>
          {canShowCopyIcon(url) ? <CopyLinkButton label={t('defect.ticket.copyLink')} onPress={onCopyLink} /> : null}
        </View>
      </Field>
      {copyError ? <Notice tone="danger" text={t('defect.ticket.copyFailed')} /> : null}
      <Button label={t('defect.ticket.viewTask')} icon="open-outline" variant="secondary" onPress={onOpenTask} />
      {linkError ? <Notice tone="danger" text={t('defect.ticket.openFailed')} /> : null}
      {failedCount > 0 ? (
        <View style={{ gap: 4 }}>
          <Notice tone="warn" icon="alert-circle-outline" text={t('defect.ticket.attachFailed', { n: failedCount })} />
          {uniqueReasons(failedAttachments).map((reason) => (
            <Txt key={reason} variant="small">
              {t('defect.ticket.attachReason', { reason })}
            </Txt>
          ))}
          <Button
            label={t('defect.ticket.retryUpload')}
            icon="refresh-outline"
            variant="secondary"
            size="sm"
            loading={retrying}
            loadingLabel={t('defect.ticket.retryingUpload')}
            disabled={busy}
            onPress={onRetryUploads}
          />
        </View>
      ) : null}
      <TicketActionHost
        personalNumber={personalNumber}
        client={client}
        patSaved
        notify={notify}
        onChanged={onTableChanged}
        onDeleted={onTicketDeleted}
        loadPat={loadPat}
        fetchFn={fetchFn}
      >
        {(api) => {
          onHostBusy(api.busy);
          const actionBusy = busy || api.busy;
          return (
            <>
              {api.errorNotice}
              <DefectIssueTable
                load={loadSessionTickets}
                refreshKey={tableRefresh}
                title={t('defect.ticket.createdList')}
                showProject={false}
                onAction={api.onAction}
                actionsDisabled={api.actionsDisabled || retrying}
              />
              <Button label={t('defect.draft.addMore')} variant="secondary" disabled={actionBusy} onPress={onAddMore} />
              <Button label={t('defect.ticket.done')} disabled={actionBusy} onPress={onDone} />
            </>
          );
        }}
      </TicketActionHost>
    </View>
  );
}
