// Phase 10 (task 35.2, Requirement 36.5): detail draft tiket (hanya-baca, modal layar penuh).
// Draft belum ada di Jira, jadi tidak ada tombol "View Jira" dan tidak ada jaringan. Lampiran lokal dipratinjau
// dari uri. Terdaftar di tumpukan overlay lewat useBackClosable (back sistem menutup).
import React from 'react';
import { Image, Modal, View } from 'react-native';
import { AppBar, Button, Card, Content, Tag, Txt } from '../ui';
import ModalFrame from './ModalFrame';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { draftAssigneeLabel, truncateText } from '../../utils/draftTable';
import { draftStatus, draftStatusKey, type TicketDraftItem } from '../../utils/ticketDraft';

export type DraftTicketViewModalProps = {
  visible: boolean;
  item: TicketDraftItem | null;
  onClose: () => void;
};

function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="label">{label}</Txt>
      <Txt variant="body">{value.trim() === '' ? '-' : value}</Txt>
    </View>
  );
}

export default function DraftTicketViewModal({ visible, item, onClose }: DraftTicketViewModalProps) {
  const { t } = useI18n();
  const shown = visible && item !== null ? item : null;
  const sheetUrl = shown !== null && typeof shown.attachmentUrl === 'string' ? shown.attachmentUrl.trim() : '';
  const sourceId = shown?.sourceId?.trim() ?? '';
  const note = shown?.note?.trim() ?? '';

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      {shown !== null ? <BackGuard onBack={onClose} /> : null}
      <ModalFrame>
        <AppBar title={t('defect.draft.view.title')} onBack={onClose} backLabel={t('defect.wiz.shell.back')} />
        {shown !== null ? (
          <Content>
            <Card style={{ gap: 16 }}>
              <Row label={t('defect.draft.col.title')} value={shown.summary} />
              <View style={{ gap: 2 }}>
                <Txt variant="label">{t('defect.draft.col.status')}</Txt>
                <View style={{ alignSelf: 'flex-start' }}>
                  <Tag
                    label={t(draftStatusKey(draftStatus(shown)))}
                    tone={draftStatus(shown) === 'draft' ? 'neutral' : 'warn'}
                  />
                </View>
              </View>
              <Row label={t('defect.ticket.priority.label')} value={shown.priority} />
              <Row label={t('defect.ticket.squad.label')} value={shown.squad} />
              <Row label={t('defect.ticket.demand.label')} value={shown.demand} />
              <Row label={t('defect.ticket.workingMonths.label')} value={shown.workingMonths} />
              <Row label={t('defect.ticket.assignee.label')} value={draftAssigneeLabel(shown)} />
              <Row label={t('defect.ticket.description.label')} value={shown.description} />
              {sourceId !== '' ? <Row label={t('defect.draft.view.sourceId')} value={sourceId} /> : null}
              {note !== '' ? <Row label={t('defect.draft.view.note')} value={note} /> : null}
              <View style={{ gap: 8 }}>
                <Txt variant="label">{t('defect.draft.view.attachments')}</Txt>
                {shown.attachments.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {shown.attachments.map((a) => (
                      <Image
                        key={a.uri}
                        source={{ uri: a.uri }}
                        style={{ width: 96, height: 96, borderRadius: 8 }}
                        accessibilityIgnoresInvertColors
                      />
                    ))}
                  </View>
                ) : null}
                {sheetUrl !== '' ? (
                  <Txt variant="small" numberOfLines={2}>
                    {t('defect.draft.view.sheetAttachment', { url: truncateText(sheetUrl, 80) })}
                  </Txt>
                ) : null}
                {shown.attachments.length === 0 && sheetUrl === '' ? (
                  <Txt variant="sub">{t('defect.draft.view.noAttachments')}</Txt>
                ) : null}
              </View>
              <Button label={t('defect.draft.view.close')} variant="secondary" onPress={onClose} />
            </Card>
          </Content>
        ) : null}
      </ModalFrame>
    </Modal>
  );
}
