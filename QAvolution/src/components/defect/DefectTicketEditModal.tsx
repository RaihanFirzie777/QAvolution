// Phase 10 Part 3 task 22.3 dan 38.1: form Update tiket (Requirement 19.6, 19.8, 21.5, 39). Bagian Attachment selalu
// tampil: galeri lampiran Jira (hanya-baca) dan gambar baru (maks 5) yang diunggah satu per satu setelah updateIssue.
// Modal layar penuh (ModalFrame, BackGuard + useBackClosable). Memuat config Jira (listFields + listPriorities),
// lalu detail lewat getIssueDetail, mengisi form lewat detailToEditable, dan menyimpan hanya field yang berubah
// lewat buildUpdateFields + updateIssue. Tanpa PAT, Jira tidak dipanggil.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppBar, Button, Card, Content, Field, LoadingSkeleton, Notice, Txt } from '../ui';
import AttachmentGallery from './AttachmentGallery';
import AttachmentViewer from './AttachmentViewer';
import ModalFrame from './ModalFrame';
import { useConfirmDialog } from '../useConfirmDialog';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import {
  createAttachmentDownloader,
  type AttachmentCleanup,
  type AttachmentDownloadPort,
} from '../../services/attachmentDownload';
import {
  expoAttachmentCleanup,
  expoAttachmentDownloadPort,
  expoAttachmentUploader,
  expoPickerPort,
} from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import { createJiraClient, type AttachmentUploader, type JiraAttachment, type JiraLoadPat } from '../../services/jiraClient';
import { pickMediaAll, type PickerPort, type PickSource } from '../../services/mediaPicker';
import { configErrorKey, resolveTicketConfig } from '../../utils/defectJiraDiscovery';
import { screenshotAttachmentMeta } from '../../utils/defectForm';
import {
  addAttachments,
  buildUpdateFields,
  canAddAttachment,
  defaultTicketConfig,
  isDirtyEdit,
  MAX_ATTACHMENTS,
  type TicketAttachment,
  type TicketConfig,
  type TicketEditable,
} from '../../utils/defectTicket';
import {
  analyzeDetail,
  canRetryUploads,
  canSaveEdit,
  detailAssigneeName,
  editFailureMessageKey,
  planSave,
  remainingNewAttachments,
  saveOutcome,
  type EditMismatch,
} from '../../utils/defectTicketEdit';
import {
  retryTargets,
  sendAttachments,
  uniqueReasons,
  type AttachmentSender,
  type FailedAttachment,
  type ResolvedAttachment,
  type UploadResult,
} from '../../utils/defectTicketFlow';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { setOperationBusy } from '../../utils/operationBusy';
import { detailErrorKey } from './DefectTicketDetailModal';
import DefectTicketFields, { type TicketFieldsValue } from './DefectTicketFields';

export type DefectTicketEditModalProps = {
  visible: boolean;
  issueKey: string | null;
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  /** saved = true bila tiket berhasil diperbarui. */
  onClose: (saved: boolean) => void;
  /** Hanya untuk tes: pengganti PAT dan fetch Jira. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  /** Hanya untuk tes: pengganti pemilih gambar, pengunggah, port unduhan, dan pembersih cache lampiran. */
  pickerPort?: PickerPort;
  uploader?: AttachmentUploader;
  downloadPort?: AttachmentDownloadPort;
  cleanup?: AttachmentCleanup;
};

/** Nama penanda operationBusy selama penyimpanan berjalan (sama dengan form buat tiket). */
const EDIT_BUSY_NAME = 'defect';

/** Bentuk edit beserta nama tampilan assignee (tidak ikut dibandingkan). */
type EditState = TicketEditable & { assigneeName: string | null };

type LoadState =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'noPat' }
  | { phase: 'error'; messageKey: string }
  | {
      phase: 'ready';
      config: TicketConfig;
      original: EditState;
      mismatches: EditMismatch[];
      /** Lampiran yang sudah ada di Jira (hanya-baca). */
      attachments: JiraAttachment[];
    };

/** Tahap operasi: 'saving' memperbarui field (dan memulai unggah), 'uploading' mengunggah gambar. */
type Stage = 'idle' | 'saving' | 'uploading';

/** Pengirim satu gambar baru ke tiket; pesan gagal klien (mis. 'HTTP 403: ...') dibawa apa adanya. */
function attachmentSender(client: Pick<ReturnType<typeof createJiraClient>, 'addAttachment'>, issueKey: string): AttachmentSender {
  return async (file) => {
    const res = await client.addAttachment({ issueKey, fileUri: file.uri, fileName: file.fileName, mimeType: file.mimeType });
    return res.ok ? { ok: true } : { ok: false, message: res.message };
  };
}

function toFailed(results: readonly UploadResult[]): FailedAttachment[] {
  return results
    .filter((r) => !r.ok)
    .map((r) => ({
      uri: r.uri,
      ...(r.name !== undefined ? { name: r.name } : {}),
      ...(r.mimeType !== undefined ? { mimeType: r.mimeType } : {}),
      message: r.message,
    }));
}

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

export default function DefectTicketEditModal({
  visible,
  issueKey,
  personalNumber,
  onClose,
  loadPat,
  fetchFn,
  pickerPort,
  uploader = expoAttachmentUploader,
  downloadPort = expoAttachmentDownloadPort,
  cleanup = expoAttachmentCleanup,
}: DefectTicketEditModalProps) {
  const { t, tm } = useI18n();
  const { confirm, dialog } = useConfirmDialog();
  const [load, setLoad] = useState<LoadState>({ phase: 'idle' });
  const [edited, setEdited] = useState<EditState | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [failure, setFailure] = useState<{ messageKey: string; detail: string | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const [guardKey, setGuardKey] = useState(0);
  const [newAttachments, setNewAttachments] = useState<TicketAttachment[]>([]);
  const [failedUploads, setFailedUploads] = useState<FailedAttachment[]>([]);
  const [fieldsSaved, setFieldsSaved] = useState(false);
  const [attachMessage, setAttachMessage] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ uri: string; name: string } | null>(null);

  const tokenRef = useRef(0);
  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const closingRef = useRef(false);
  const loadPatRef = useRef(loadPat);
  loadPatRef.current = loadPat;
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const loadRef = useRef(load);
  loadRef.current = load;
  const editedRef = useRef(edited);
  editedRef.current = edited;
  const newAttRef = useRef(newAttachments);
  newAttRef.current = newAttachments;
  const failedRef = useRef(failedUploads);
  failedRef.current = failedUploads;
  const fieldsSavedRef = useRef(false);
  /** Ada perubahan yang sudah masuk ke Jira (field tersimpan atau minimal satu gambar terunggah). */
  const changedRef = useRef(false);
  const cleanupRef = useRef(cleanup);
  cleanupRef.current = cleanup;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const busy = visible && stage !== 'idle';

  // Penundaan sesi selama menyimpan; dilepas saat selesai, saat ditutup, atau saat unmount.
  useEffect(() => {
    if (!busy) return;
    setOperationBusy(EDIT_BUSY_NAME, true);
    return () => setOperationBusy(EDIT_BUSY_NAME, false);
  }, [busy]);

  const loadPatFn = useCallback<JiraLoadPat>(() => {
    const custom = loadPatRef.current;
    return custom ? custom() : jiraCredentials.load(personalNumber);
  }, [personalNumber]);

  const makeClient = useCallback(
    () => createJiraClient(loadPatFn, (url, init) => (fetchRef.current ?? globalFetch)(url, init), { uploader }),
    [loadPatFn, uploader],
  );

  // Memuat config dan detail. Token menolak respons usang saat issueKey berubah, modal ditutup, atau "Coba lagi".
  useEffect(() => {
    const token = ++tokenRef.current;
    setFailure(null);
    setStage('idle');
    setNewAttachments([]);
    setFailedUploads([]);
    setFieldsSaved(false);
    setAttachMessage(null);
    setViewer(null);
    fieldsSavedRef.current = false;
    changedRef.current = false;
    busyRef.current = false;
    closingRef.current = false;
    if (!visible || issueKey === null || issueKey === '') {
      setLoad({ phase: 'idle' });
      setEdited(null);
      return;
    }
    const stale = () => token !== tokenRef.current || !mountedRef.current;
    setLoad({ phase: 'loading' });
    setEdited(null);
    void (async () => {
      let next: LoadState;
      let initial: EditState | null = null;
      try {
        let pat: string | null = null;
        try {
          pat = await loadPatFn();
        } catch {
          pat = null;
        }
        if (stale()) return;
        if (pat === null || pat.trim() === '') {
          setLoad({ phase: 'noPat' });
          return;
        }
        const client = makeClient();
        const [fields, priorities] = await Promise.all([client.listFields(), client.listPriorities()]);
        if (stale()) return;
        if (!fields.ok) {
          next = { phase: 'error', messageKey: configErrorKey(fields.error, fields.message) };
        } else if (!priorities.ok) {
          next = { phase: 'error', messageKey: configErrorKey(priorities.error, priorities.message) };
        } else {
          const resolved = resolveTicketConfig(fields.value, priorities.value, defaultTicketConfig());
          if (!resolved.ok) {
            next = { phase: 'error', messageKey: configErrorKey(resolved.reason) };
          } else {
            const config = resolved.config;
            const extraFieldIds = [config.squadFieldId, config.demandFieldId ?? '', config.workingMonthsFieldId ?? ''].filter(
              (id) => id.trim() !== '',
            );
            const detail = await client.getIssueDetail({ key: issueKey, extraFieldIds });
            if (stale()) return;
            if (!detail.ok) {
              next = { phase: 'error', messageKey: detailErrorKey(detail.error, detail.message) };
            } else {
              const analyzed = analyzeDetail(detail.value, config);
              const original: EditState = { ...analyzed.editable, assigneeName: detailAssigneeName(detail.value) };
              initial = original;
              next = {
                phase: 'ready',
                config,
                original,
                mismatches: analyzed.mismatches,
                attachments: Array.isArray(detail.value.attachments) ? detail.value.attachments : [],
              };
            }
          }
        }
      } catch {
        if (stale()) return;
        next = { phase: 'error', messageKey: 'defect.detail.error.generic' };
      }
      setLoad(next);
      setEdited(initial);
    })();
    return () => {
      tokenRef.current += 1;
    };
  }, [visible, issueKey, retry, loadPatFn, makeClient]);

  const ready = load.phase === 'ready' ? load : null;
  const assigneeClient = useMemo(() => (ready !== null ? makeClient() : null), [ready !== null, makeClient]);
  const locked = busy;
  // Setelah field tersimpan (Req 39.6) field dikunci agar Simpan berikutnya hanya mengunggah gambar.
  const fieldsLocked = locked || fieldsSaved;
  const canSave =
    ready !== null &&
    edited !== null &&
    canSaveEdit(ready.original, edited, ready.config, busy, { newAttachmentCount: newAttachments.length, fieldsSaved });
  const dirty = ready !== null && edited !== null && isDirtyEdit(ready.original, edited);

  // Unduhan lampiran berautentikasi (sama dengan layar Lihat).
  const downloader = useMemo(() => createAttachmentDownloader(loadPatFn, downloadPort), [loadPatFn, downloadPort]);

  // Saat modal ditutup atau tiket berganti: tutup penampil dan bersihkan cache lampiran (Requirement 29.5).
  useEffect(() => {
    if (!visible || issueKey === null || issueKey === '') return undefined;
    return () => {
      setViewer(null);
      void Promise.resolve(cleanupRef.current([])).catch(() => undefined);
    };
  }, [visible, issueKey]);

  const close = useCallback(
    (saved: boolean) => {
      if (closingRef.current) return;
      closingRef.current = true;
      onClose(saved);
    },
    [onClose],
  );

  /** Back sistem, tombol back AppBar, dan onRequestClose. Sibuk: tidak menutup; ada perubahan: konfirmasi. */
  const handleBack = () => {
    if (busyRef.current) {
      setGuardKey((k) => k + 1);
      return;
    }
    const current = loadRef.current;
    const currentEdited = editedRef.current;
    // Perubahan field (terhadap 'original' terbaru) atau gambar baru yang belum terunggah memerlukan konfirmasi.
    const isDirty =
      (current.phase === 'ready' && currentEdited !== null && isDirtyEdit(current.original, currentEdited)) ||
      newAttRef.current.length > 0;
    // Bila sebagian perubahan sudah masuk ke Jira, penutupan memuat ulang tabel.
    const closeSaved = () => close(changedRef.current);
    if (!isDirty) {
      closeSaved();
      return;
    }
    confirm({
      title: t('defect.edit.leave.title'),
      message: t('defect.edit.leave.body'),
      confirmLabel: t('defect.edit.leave.discard'),
      cancelLabel: t('defect.edit.leave.keep'),
      tone: 'danger',
      onConfirm: closeSaved,
    });
    // Entri overlay didaftarkan lagi karena form tetap terbuka sampai dikonfirmasi.
    setGuardKey((k) => k + 1);
  };

  const patch = (p: Partial<TicketFieldsValue>) => setEdited((e) => (e === null ? e : ({ ...e, ...p } as EditState)));

  /** Gambar baru menjadi berkas siap kirim dengan nama unik per tiket dan MIME gambar. */
  const resolveNew = (items: readonly TicketAttachment[], key: string): ResolvedAttachment[] => {
    const stamp = Date.now();
    return items.map((a, n) => {
      const meta = screenshotAttachmentMeta(a.uri, `${key}-${stamp}-${n + 1}`);
      return {
        uri: a.uri,
        name: a.name && a.name !== '' ? a.name : meta.fileName,
        mimeType: a.mimeType && a.mimeType.startsWith('image/') ? a.mimeType : meta.mimeType,
      };
    });
  };

  /** Menyimpan hasil unggah ke state: yang berhasil keluar dari daftar baru, yang gagal masuk daftar gagal. */
  const applyUploads = (results: readonly UploadResult[]) => {
    if (results.some((r) => r.ok)) changedRef.current = true;
    if (!mountedRef.current) return;
    setNewAttachments((cur) => remainingNewAttachments(cur, results));
    setFailedUploads(toFailed(results));
  };

  const save = async () => {
    const current = loadRef.current;
    const snapshot = editedRef.current;
    if (busyRef.current || current.phase !== 'ready' || snapshot === null || issueKey === null) return;
    const queue = newAttRef.current.slice();
    const alreadySaved = fieldsSavedRef.current;
    if (
      !canSaveEdit(current.original, snapshot, current.config, false, {
        newAttachmentCount: queue.length,
        fieldsSaved: alreadySaved,
      })
    ) {
      return;
    }
    const plan = planSave({
      fieldsDirty: isDirtyEdit(current.original, snapshot),
      newCount: queue.length,
      fieldsSaved: alreadySaved,
    });

    busyRef.current = true;
    setStage('saving');
    setFailure(null);
    let updateOk = true;
    let failed: { messageKey: string; detail: string | null } | null = null;
    let uploads: UploadResult[] = [];
    try {
      const client = makeClient();
      if (plan.callUpdate) {
        const fields = buildUpdateFields(current.original, snapshot, current.config);
        if (Object.keys(fields).length > 0) {
          const result = await client.updateIssue({ key: issueKey, fields });
          if (result.ok) changedRef.current = true;
          else {
            updateOk = false;
            failed = editFailureMessageKey(result.error, result.message);
          }
        }
      }
      if (updateOk) {
        // Field dianggap tersimpan (berhasil, atau tidak ada yang berubah); 'original' diperbarui agar
        // penyimpanan berikutnya tidak mengirim ulang field yang sama.
        fieldsSavedRef.current = true;
        if (mountedRef.current) {
          setFieldsSaved(true);
          const next: LoadState = { ...current, original: snapshot };
          loadRef.current = next;
          setLoad(next);
        }
        if (plan.uploadCount > 0) {
          setStage('uploading');
          uploads = await sendAttachments(attachmentSender(client, issueKey), resolveNew(queue, issueKey));
        }
      }
    } catch {
      updateOk = false;
      failed = { messageKey: 'defect.error.generic', detail: null };
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setStage('idle');
        setFailure(failed);
      }
    }
    if (uploads.length > 0) applyUploads(uploads);
    if (saveOutcome({ updateOk, uploads }) === 'closeSaved') close(true);
  };

  /** "Coba unggah lagi": hanya gambar yang gagal, ke tiket yang sama; tidak memanggil updateIssue (Req 39.6). */
  const retryUploads = async () => {
    if (busyRef.current || issueKey === null || !canRetryUploads(failedRef.current)) return;
    busyRef.current = true;
    setStage('uploading');
    setFailure(null);
    let results: UploadResult[] = [];
    try {
      results = await sendAttachments(attachmentSender(makeClient(), issueKey), retryTargets(failedRef.current));
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setStage('idle');
    }
    applyUploads(results);
    // Selesai bila semua yang gagal berhasil dan tidak ada gambar baru lain yang belum terkirim.
    if (
      saveOutcome({ updateOk: true, uploads: results }) === 'closeSaved' &&
      remainingNewAttachments(newAttRef.current, results).length === 0
    ) {
      close(true);
    }
  };

  const pickAttachment = async (source: PickSource) => {
    if (busyRef.current) return;
    setAttachMessage(null);
    if (!canAddAttachment(newAttRef.current.length)) {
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
    const added = addAttachments(newAttRef.current, assets);
    setNewAttachments(added.next);
    if (picked.rejected === true || added.rejectedNonImage > 0) setAttachMessage(t('defect.ticket.attach.onlyImage'));
    else if (added.rejectedOverLimit > 0) setAttachMessage(t('defect.ticket.attach.max'));
  };

  const removeAttachment = (uri: string) => {
    if (busyRef.current) return;
    setAttachMessage(null);
    setNewAttachments((cur) => cur.filter((a) => a.uri !== uri));
    setFailedUploads((cur) => cur.filter((f) => f.uri !== uri));
  };

  const full = newAttachments.length >= MAX_ATTACHMENTS;
  const failureReasons = uniqueReasons(failedUploads);

  const attachmentSlot = ready !== null ? (
    <Field label={t('defect.edit.attach.label')} hint={t('defect.ticket.attach.max')}>
      {ready.attachments.length > 0 ? (
        <AttachmentGallery
          attachments={ready.attachments}
          downloader={downloader}
          onOpen={(uri, name) => setViewer({ uri, name })}
        />
      ) : (
        <Txt variant="small">{t('defect.edit.attach.empty')}</Txt>
      )}
      <Txt variant="label">{t('defect.edit.attach.add')}</Txt>
      {newAttachments.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {newAttachments.map((a) => (
            <View key={a.uri} style={{ width: 72, height: 72 }}>
              <Image source={{ uri: a.uri }} style={{ width: 72, height: 72, borderRadius: 8 }} accessibilityIgnoresInvertColors />
              {!locked ? (
                <Pressable
                  onPress={() => removeAttachment(a.uri)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={t('defect.ticket.attach.remove')}
                  style={{ position: 'absolute', top: -6, right: -6 }}
                >
                  <Ionicons name="close-circle" size={22} color="#C62828" />
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          label={t('defect.ticket.attach.gallery')}
          icon="images-outline"
          variant="secondary"
          size="sm"
          disabled={full || locked}
          onPress={() => void pickAttachment('gallery')}
        />
        <Button
          label={t('defect.ticket.attach.camera')}
          icon="camera-outline"
          variant="secondary"
          size="sm"
          disabled={full || locked}
          onPress={() => void pickAttachment('camera')}
        />
      </View>
      {attachMessage !== null ? <Txt variant="small">{attachMessage}</Txt> : null}
    </Field>
  ) : null;

  const body = () => {
    if (load.phase === 'idle' || load.phase === 'loading') return <LoadingSkeleton label={t('defect.edit.loading')} />;
    if (load.phase === 'noPat') return <Notice tone="warn" icon="alert-circle-outline" text={t('defect.edit.patMissing')} />;
    if (load.phase === 'error') {
      return (
        <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
          <Notice tone="danger" icon="alert-circle-outline" text={t(load.messageKey)} />
          <Button label={t('defect.edit.retry')} variant="secondary" size="sm" onPress={() => setRetry((n) => n + 1)} />
        </View>
      );
    }
    if (edited === null) return <LoadingSkeleton label={t('defect.edit.loading')} />;
    const mismatchNames = load.mismatches.map((m) => t(`defect.edit.field.${m}`)).join(', ');
    return (
      <View style={{ gap: 16 }}>
        {load.mismatches.length > 0 ? (
          <Notice tone="warn" icon="alert-circle-outline" text={t('defect.edit.mismatch', { fields: mismatchNames })} />
        ) : null}
        <DefectTicketFields
          mode="edit"
          value={edited as unknown as TicketFieldsValue}
          onChange={patch}
          disabled={fieldsLocked}
          config={load.config}
          assigneeClient={assigneeClient}
          attachmentSlot={attachmentSlot}
        />
        {failedUploads.length > 0 ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            <Notice tone="warn" icon="alert-circle-outline" text={t('defect.edit.attach.failed', { n: failedUploads.length })} />
            {failureReasons.map((reason) => (
              <Txt key={reason} variant="small">
                {t('defect.ticket.attachReason', { reason })}
              </Txt>
            ))}
            <Button
              label={t('defect.edit.attach.retry')}
              icon="refresh-outline"
              variant="secondary"
              size="sm"
              disabled={busy || !canRetryUploads(failedUploads)}
              onPress={() => void retryUploads()}
            />
          </View>
        ) : null}
        {failure !== null ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
            <Notice tone="danger" icon="alert-circle-outline" text={t(failure.messageKey)} />
            {failure.detail !== null ? <Txt variant="small">{tm(failure.detail)}</Txt> : null}
          </View>
        ) : null}
        {!dirty && newAttachments.length === 0 && !busy ? <Txt variant="small">{t('defect.edit.noChanges')}</Txt> : null}
        <Button
          label={t('defect.edit.save')}
          onPress={() => void save()}
          disabled={!canSave}
          loading={busy}
          loadingLabel={stage === 'uploading' ? t('defect.edit.attach.uploading') : t('defect.edit.saving')}
        />
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={handleBack}>
      {visible ? <BackGuard key={guardKey} onBack={handleBack} /> : null}
      <ModalFrame>
        <AppBar title={t('defect.edit.title')} onBack={locked ? undefined : handleBack} backLabel={t('defect.wiz.shell.back')} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          {visible ? (
            <Content keyboardShouldPersistTaps="handled">
              <Card style={{ gap: 16 }}>
                {issueKey !== null && issueKey !== '' ? <Txt variant="title">{issueKey}</Txt> : null}
                {body()}
              </Card>
            </Content>
          ) : null}
        </KeyboardAvoidingView>
      </ModalFrame>
      <AttachmentViewer
        visible={visible && viewer !== null}
        uri={viewer?.uri ?? null}
        name={viewer?.name ?? ''}
        onClose={() => setViewer(null)}
      />
      {dialog}
    </Modal>
  );
}
