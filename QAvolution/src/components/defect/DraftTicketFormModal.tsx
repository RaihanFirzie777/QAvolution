// Phase 10 (task 35.2, Requirement 36.3, 36.5): form Tambah atau Ubah draft tiket (modal layar penuh).
// Memakai DefectTicketFields (mode 'create', tanpa slot Jira Task Link) sehingga pilihan Priority, Squad, Demand,
// Working Months, dan Assignee satu sumber dengan form tiket. Tidak memanggil Jira; draft diserahkan lewat onSave.
// Terdaftar di tumpukan overlay lewat BackGuard + useBackClosable. Keluar dengan isian berubah memakai
// dialog konfirmasi (useConfirmDialog, dirender di dalam Modal ini; Req 54.3).
import React, { useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppBar, Button, Card, Content, Field, Txt } from '../ui';
import { useConfirmDialog } from '../useConfirmDialog';
import DefectTicketFields from './DefectTicketFields';
import ModalFrame from './ModalFrame';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { expoPickerPort } from '../../services/expoAdapters';
import type { JiraClient } from '../../services/jiraClient';
import { pickMediaAll, type PickerPort, type PickSource } from '../../services/mediaPicker';
import { confirmSpec } from '../../utils/confirmDialog';
import { screenshotAttachmentMeta } from '../../utils/defectForm';
import {
  addAttachments,
  canAddAttachment,
  MAX_ATTACHMENTS,
  type TicketAttachment,
  type TicketConfig,
} from '../../utils/defectTicket';
import { draftChanged, truncateText } from '../../utils/draftTable';
import { nextId } from '../../utils/ids';
import { draftIssues, newDraftItem, type TicketDraftItem } from '../../utils/ticketDraft';

export type DraftTicketFormModalProps = {
  visible: boolean;
  mode: 'add' | 'edit';
  /** Draft yang diubah (mode 'edit'). */
  initial?: TicketDraftItem;
  config: TicketConfig | null;
  /** Untuk AssigneePicker; null bila PAT Jira belum ada. */
  assigneeClient: Pick<JiraClient, 'searchUsers'> | null;
  /** Priority bawaan draft baru. */
  priorityDefault: string;
  /** Draft hasil form; pemanggil menutup form. */
  onSave: (item: TicketDraftItem) => void;
  onClose: () => void;
  idFactory?: () => string;
  /** Hanya untuk tes: pengganti pemilih gambar. */
  pickerPort?: PickerPort;
};

// Penghitung id draft untuk seluruh sesi, sehingga dua draft di milidetik yang sama tetap berbeda.
let draftCounter = 0;
function generateDraftId(): string {
  const id = nextId('TD', { now: Date.now(), counter: draftCounter });
  draftCounter += 1;
  return id;
}

/** Mendaftar ke tumpukan overlay; induk mengganti `key` agar entri didaftarkan lagi bila form tidak ditutup. */
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

export default function DraftTicketFormModal({
  visible,
  mode,
  initial,
  config,
  assigneeClient,
  priorityDefault,
  onSave,
  onClose,
  idFactory,
  pickerPort,
}: DraftTicketFormModalProps) {
  const { t, tm } = useI18n();
  const { confirm, dialog } = useConfirmDialog();
  const [item, setItem] = useState<TicketDraftItem>(() => newDraftItem({ id: '', priority: priorityDefault }));
  const [attachMessage, setAttachMessage] = useState<string | null>(null);
  const [guardKey, setGuardKey] = useState(0);
  const baselineRef = useRef<TicketDraftItem>(item);
  const itemRef = useRef(item);
  itemRef.current = item;
  const priorityTouchedRef = useRef(false);
  const mountedRef = useRef(true);
  const closingRef = useRef(false);

  function blankItem(): TicketDraftItem {
    return newDraftItem({ id: idFactory?.() ?? generateDraftId(), priority: priorityDefault });
  }

  // Setiap kali dibuka: isian baru (add) atau salinan draft (edit). Disesuaikan saat render agar tanpa kilasan lama.
  const [seenVisible, setSeenVisible] = useState(false);
  if (visible !== seenVisible) {
    setSeenVisible(visible);
    if (visible) {
      const start =
        mode === 'edit' && initial !== undefined
          ? { ...initial, attachments: initial.attachments.map((a) => ({ ...a })) }
          : blankItem();
      baselineRef.current = start;
      setItem(start);
      setAttachMessage(null);
      priorityTouchedRef.current = false;
      closingRef.current = false;
    }
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Priority bawaan dari Jira dapat tiba setelah form dibuka; dipakai selama user belum memilih sendiri.
  useEffect(() => {
    if (mode !== 'add' || priorityTouchedRef.current) return;
    baselineRef.current = { ...baselineRef.current, priority: priorityDefault };
    setItem((i) => (i.priority === priorityDefault ? i : { ...i, priority: priorityDefault }));
  }, [mode, priorityDefault]);

  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose();
  };

  /** Back sistem, tombol back AppBar, dan onRequestClose. */
  const handleBack = () => {
    if (!draftChanged(itemRef.current, baselineRef.current)) {
      close();
      return;
    }
    confirm({
      ...confirmSpec(t('defect.draft.leave.title'), t('defect.draft.leave.body'), {
        confirmLabel: t('defect.draft.leave.discard'),
        cancelLabel: t('defect.draft.leave.keep'),
        tone: 'danger',
      }),
      onConfirm: close,
    });
    setGuardKey((k) => k + 1);
  };

  const patch = (p: Partial<TicketDraftItem>) => {
    if (p.priority !== undefined) priorityTouchedRef.current = true;
    setItem((i) => ({ ...i, ...p }));
  };

  const pickAttachment = async (source: PickSource) => {
    setAttachMessage(null);
    if (!canAddAttachment(itemRef.current.attachments.length)) {
      setAttachMessage(t('defect.ticket.attach.max'));
      return;
    }
    const picked = await pickMediaAll(pickerPort ?? expoPickerPort, source);
    if (!mountedRef.current) return;
    if (picked.status === 'cancelled') return;
    if (picked.status !== 'picked') {
      setAttachMessage(tm(picked.message));
      return;
    }
    const assets: TicketAttachment[] = picked.items.map((it) => {
      const meta = screenshotAttachmentMeta(it.uri, 'ticket');
      return it.type === 'image'
        ? { uri: it.uri, name: meta.fileName, mimeType: meta.mimeType }
        : { uri: it.uri, mimeType: 'video/mp4' };
    });
    const added = addAttachments(itemRef.current.attachments, assets);
    setItem((i) => ({ ...i, attachments: added.next }));
    if (picked.rejected === true || added.rejectedNonImage > 0) setAttachMessage(t('defect.ticket.attach.onlyImage'));
    else if (added.rejectedOverLimit > 0) setAttachMessage(t('defect.ticket.attach.max'));
  };

  const removeAttachment = (uri: string) => {
    setAttachMessage(null);
    setItem((i) => ({ ...i, attachments: i.attachments.filter((a) => a.uri !== uri) }));
  };

  const canSave = draftIssues(item).length === 0;
  const save = () => {
    if (!canSave || closingRef.current) return;
    onSave(itemRef.current);
  };

  const sheetUrl = typeof item.attachmentUrl === 'string' ? item.attachmentUrl.trim() : '';
  const full = item.attachments.length >= MAX_ATTACHMENTS;

  const attachmentSlot = (
    <Field label={t('defect.ticket.attach.label')} hint={t('defect.ticket.attach.max')}>
      {item.attachments.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {item.attachments.map((a) => (
            <View key={a.uri} style={{ width: 72, height: 72 }}>
              <Image source={{ uri: a.uri }} style={{ width: 72, height: 72, borderRadius: 8 }} accessibilityIgnoresInvertColors />
              <Pressable
                onPress={() => removeAttachment(a.uri)}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t('defect.ticket.attach.remove')}
                style={{ position: 'absolute', top: -6, right: -6 }}
              >
                <Ionicons name="close-circle" size={22} color="#C62828" />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {sheetUrl !== '' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Txt variant="small" numberOfLines={1} style={{ flex: 1 }}>
            {t('defect.draft.form.sheetAttachment', { url: truncateText(sheetUrl, 48) })}
          </Txt>
          <Pressable
            onPress={() => patch({ attachmentUrl: null })}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('defect.draft.form.sheetAttachment.remove')}
          >
            <Ionicons name="close-circle" size={22} color="#C62828" />
          </Pressable>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label={t('defect.ticket.attach.gallery')}
          icon="images-outline"
          variant="secondary"
          size="sm"
          disabled={full}
          onPress={() => void pickAttachment('gallery')}
        />
        <Button
          label={t('defect.ticket.attach.camera')}
          icon="camera-outline"
          variant="secondary"
          size="sm"
          disabled={full}
          onPress={() => void pickAttachment('camera')}
        />
      </View>
      {attachMessage !== null ? <Txt variant="small">{attachMessage}</Txt> : null}
    </Field>
  );

  const title = mode === 'add' ? t('defect.draft.form.addTitle') : t('defect.draft.form.editTitle');

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={handleBack}>
      {visible ? <BackGuard key={guardKey} onBack={handleBack} /> : null}
      <ModalFrame>
        <AppBar title={title} onBack={handleBack} backLabel={t('defect.wiz.shell.back')} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          {visible ? (
            <Content keyboardShouldPersistTaps="handled">
              <Card style={{ gap: 16 }}>
                <DefectTicketFields
                  mode="create"
                  value={item}
                  onChange={patch}
                  config={config}
                  assigneeClient={assigneeClient}
                  attachmentSlot={attachmentSlot}
                />
                <Button
                  label={mode === 'add' ? t('defect.draft.form.add') : t('defect.draft.form.save')}
                  onPress={save}
                  disabled={!canSave}
                />
              </Card>
            </Content>
          ) : null}
        </KeyboardAvoidingView>
      </ModalFrame>
      {dialog}
    </Modal>
  );
}
