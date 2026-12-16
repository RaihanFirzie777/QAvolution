// Phase 10 Part 3 (revisi) task 11.3: langkah Kirim Defect_Wizard.
// Requirement 6.1 sampai 6.8. Keputusan murni (tombol aktif, progres, galat, ringkasan, lampiran) ada di
// utils/defectSend. Tiket dibuat satu defect per panggilan createDefectIssues dengan parent = Task SIT
// kelompok, agar progres, unduhan gambar URL, dan penghentian per defect jelas (pola DefectImportModal).
// Key disimpan ke store di onCreated, sebelum lampiran dan defect berikutnya. `group` dibaca wizard dari
// store, jadi "Coba lagi" hanya mengirim defect yang belum punya key.
import React, { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Card, ErrorText, Notice, ProgressBar, SectionLabel, Tag, TextButton, Txt } from '../ui';
import { DEFECT_JIRA_CONFIG } from '../../constants/defectJira';
import { useI18n } from '../../i18n/I18nProvider';
import { expoAttachmentUploader, expoScreenshotDownloadPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import { createJiraClient, type JiraDefectBatchItem, type JiraLoadPat } from '../../services/jiraClient';
import { useStore } from '../../store/StoreProvider';
import { buildSummary, type DefectDraft } from '../../utils/defectDraft';
import { screenshotAttachmentMeta } from '../../utils/defectForm';
import { hasJiraKey, pendingDefects, pnBreakdown, type DefectGroup } from '../../utils/defectGroup';
import {
  downloadMimeType,
  isUsableDownload,
  type ScreenshotDownloadPort,
} from '../../utils/defectImportFlow';
import {
  attachmentPlan,
  progressPercent,
  progressVars,
  sendFailure,
  sendReadiness,
  sendSummary,
  unexpectedSendFailure,
  type SendFailure,
} from '../../utils/defectSend';
import { haptic } from '../../utils/haptics';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { jiraBrowseUrl } from './defectTone';

export type DefectSendStepProps = {
  /** Kelompok terbaru dari store (dibaca wizard). */
  group: DefectGroup;
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  /** Dipanggil saat status sibuk berubah, agar wizard mengunci back dan setOperationBusy. */
  onBusyChange: (busy: boolean) => void;
  /** Kembali ke langkah Review. Nonaktif saat sibuk. */
  onBack: () => void;
  /** Tombol "Selesai" pada ringkasan akhir. */
  onFinish: () => void;
  /** Hanya untuk tes: pengganti PAT, fetch, dan unduhan produksi. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  downloadPort?: ScreenshotDownloadPort;
};

type Progress = { n: number; total: number };
type Prepared = {
  attachment: { fileUri: string; fileName: string; mimeType: string } | null;
  /** Berkas unduhan di cache, dihapus setelah defect selesai diproses. */
  cacheUri: string | null;
  /** Lampiran ada tetapi tidak bisa disiapkan (URL tidak valid atau unduhan gagal). */
  failed: boolean;
};

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

/** Menyiapkan lampiran satu defect. Gagal unduh hanya menjadi catatan (Requirement 6.5). */
async function prepareAttachment(draft: DefectDraft, port: ScreenshotDownloadPort): Promise<Prepared> {
  const none: Prepared = { attachment: null, cacheUri: null, failed: false };
  const plan = attachmentPlan(draft);
  if (plan.kind === 'none') return none;
  if (plan.kind === 'invalid') return { ...none, failed: true };
  if (plan.kind === 'local') {
    const meta = screenshotAttachmentMeta(plan.uri, draft.defectId);
    return { attachment: { fileUri: plan.uri, fileName: meta.fileName, mimeType: meta.mimeType }, cacheUri: null, failed: false };
  }
  const meta = screenshotAttachmentMeta(plan.url, draft.defectId);
  try {
    const d = await port.download(plan.url);
    if (!isUsableDownload(d)) {
      if (d.uri !== '') await port.remove(d.uri).catch(() => undefined);
      return { ...none, failed: true };
    }
    return {
      attachment: { fileUri: d.uri, fileName: meta.fileName, mimeType: downloadMimeType(d, meta.mimeType) },
      cacheUri: d.uri,
      failed: false,
    };
  } catch {
    return { ...none, failed: true };
  }
}

export default function DefectSendStep({
  group,
  personalNumber,
  onBusyChange,
  onBack,
  onFinish,
  loadPat,
  fetchFn,
  downloadPort,
}: DefectSendStepProps) {
  const { t, tm } = useI18n();
  const { markDefectCreated, markDefectAttachment } = useStore();

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [runError, setRunError] = useState<SendFailure | null>(null);
  const [linkError, setLinkError] = useState(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const pending = pendingDefects(group);
  const breakdown = pnBreakdown(group);
  const createdCount = group.defects.filter(hasJiraKey).length;
  const readiness = sendReadiness({ pendingCount: pending.length, busy, config: DEFECT_JIRA_CONFIG });
  const summary = sendSummary(group);
  const finished = summary.allCreated && !busy;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);

  const openKey = (key: string) => {
    setLinkError(false);
    Linking.openURL(jiraBrowseUrl(key)).catch(() => {
      if (mountedRef.current) setLinkError(true);
    });
  };

  const createAll = async () => {
    if (busyRef.current || !readiness.canSend) return;
    const queue = pendingDefects(group);
    if (queue.length === 0) return;
    const groupId = group.id;
    const port = downloadPort ?? expoScreenshotDownloadPort;

    busyRef.current = true;
    setBusy(true);
    setRunError(null);
    let done = 0;
    let current: string | null = null;
    let failure: SendFailure | null = null;
    try {
      const load = loadPat ?? (() => jiraCredentials.load(personalNumber));
      const client = createJiraClient(load, fetchFn ?? globalFetch, { uploader: expoAttachmentUploader });
      for (let i = 0; i < queue.length; i += 1) {
        if (!mountedRef.current) break;
        const draft = queue[i];
        current = draft.defectId;
        setProgress({ n: i + 1, total: queue.length });
        const prepared = await prepareAttachment(draft, port);
        const item: JiraDefectBatchItem = {
          id: draft.defectId,
          parentKey: group.sitTaskKey,
          issueTypeName: DEFECT_JIRA_CONFIG.issueTypeName,
          summary: buildSummary(draft.description),
          description: draft.description,
          assigneePn: draft.assigneePn.trim(),
          priorityName: DEFECT_JIRA_CONFIG.priorityMap[draft.severity],
          extraFields: DEFECT_JIRA_CONFIG.extraFields,
          existingKey: draft.jiraKey,
          attachment: prepared.attachment,
        };
        try {
          const result = await client.createDefectIssues({
            items: [item],
            // Key disimpan segera, sebelum lampiran dan defect berikutnya (Requirement 6.3).
            onCreated: (id, key) => markDefectCreated(groupId, id, key),
            onAttached: (id) => markDefectAttachment(groupId, id, true),
          });
          const made = result.created[0];
          if (made && (prepared.failed || made.attachmentFailed)) markDefectAttachment(groupId, draft.defectId, false);
          if (!result.ok) {
            failure = sendFailure(draft.defectId, done, result.error, result.message);
            break;
          }
          done += 1;
        } finally {
          if (prepared.cacheUri !== null) await port.remove(prepared.cacheUri).catch(() => undefined);
        }
      }
    } catch {
      failure = unexpectedSendFailure(current, done);
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setBusy(false);
        setProgress(null);
        setRunError(failure);
        if (failure) haptic.error();
        else haptic.success();
      }
    }
  };

  const progressLabel = progress !== null ? t('defect.wiz.send.progress', progressVars(progress.n, progress.total)) : undefined;

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 8 }}>
        <SectionLabel text={t('defect.wiz.send.summary')} />
        <Txt variant="small">{t('defect.wiz.send.groupTitle')}</Txt>
        <Txt>{group.title}</Txt>
        <Txt variant="small">{t('defect.wiz.send.sit')}</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
          <Tag label={group.sitTaskKey} mono />
          {group.sitTaskTitle.trim() !== '' ? <Txt>{group.sitTaskTitle}</Txt> : null}
        </View>
        <Txt>{t('defect.wiz.send.toCreate', { n: pending.length })}</Txt>
        {createdCount > 0 ? <Txt variant="small">{t('defect.wiz.send.alreadyCreated', { n: createdCount })}</Txt> : null}
        {breakdown.length > 0 ? (
          <View style={{ gap: 4 }}>
            <Txt variant="small">{t('defect.wiz.send.perPn')}</Txt>
            {breakdown.map((b) => (
              <Txt key={`pn-${b.pn}`}>{t('defect.wiz.send.pnRow', { pn: b.pn === '' ? '-' : b.pn, n: b.count })}</Txt>
            ))}
          </View>
        ) : null}
      </Card>

      {readiness.block === 'config' ? (
        <Notice text={t('defect.wiz.send.config')} tone="warn" icon="alert-circle-outline" />
      ) : null}
      {readiness.block === 'empty' && !finished ? <Notice text={t('defect.wiz.send.nothing')} tone="warn" /> : null}

      {busy && progress !== null ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          <Txt variant="small">{t('defect.wiz.send.locked')}</Txt>
          <Txt>{progressLabel}</Txt>
          <ProgressBar value={progressPercent(progress.n, progress.total)} />
        </View>
      ) : null}

      {runError !== null ? (
        <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
          <ErrorText
            text={
              runError.defectId !== null
                ? t('defect.wiz.send.failedAt', { id: runError.defectId, done: runError.done })
                : t('defect.wiz.send.failedGeneric', { done: runError.done })
            }
          />
          <ErrorText text={t(runError.messageKey)} />
          {runError.detail !== null ? <ErrorText text={tm(runError.detail)} /> : null}
        </View>
      ) : null}

      {finished ? (
        <Card style={{ gap: 8 }}>
          <SectionLabel text={t('defect.wiz.send.doneTitle')} count={summary.created} />
          <Txt variant="small">
            {t('defect.wiz.send.doneCount', { created: summary.created, failed: summary.attachmentFailed })}
          </Txt>
          {summary.items.map((item) => (
            <View key={item.defectId} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
              <Tag label={item.defectId} mono />
              <TextButton
                label={item.key}
                icon="open-outline"
                accessibilityLabel={t('defect.wiz.send.openKey', { key: item.key })}
                onPress={() => openKey(item.key)}
              />
              {item.attachmentFailed ? <Tag label={t('defect.wiz.send.attachFailed')} tone="warn" /> : null}
            </View>
          ))}
          {linkError ? <ErrorText text={t('defect.wiz.send.openFailed')} /> : null}
          <Button label={t('defect.wiz.send.finish')} onPress={onFinish} />
        </Card>
      ) : (
        <Button
          label={runError !== null ? t('defect.wiz.send.retry') : t('defect.wiz.send.createAll')}
          onPress={() => void createAll()}
          disabled={!readiness.canSend}
          loading={busy}
          loadingLabel={progressLabel}
        />
      )}

      {!finished ? (
        <Button label={t('defect.wiz.send.back')} variant="secondary" disabled={busy} onPress={onBack} />
      ) : null}
    </View>
  );
}
