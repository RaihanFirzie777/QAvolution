// src/screens/scenario/ScenarioRunScreen.tsx
// Phase 8 task 6.4: layar run berisi daftar test case sebagai dropdown. Per test case
// tester mengisi status (Pass/Fail/Blocked) dan evidence per device (Android, iOS, Huawei).
// Draft hasil dimiliki ScenarioFlow; layar ini tidak menulis ke store.
// Task 6.5: field "Link folder Confluence". Task 7.x: tombol "Selesai & Upload", hasil publish, dan tombol "Tutup".

import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import ConfluenceBadge from '../../components/ConfluenceBadge';
import EvidenceViewer from '../../components/EvidenceViewer';
import RunTestCaseDropdown, { type EvidenceSource } from '../../components/RunTestCaseDropdown';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Content, Field, Input, Notice, ProgressBar, Screen, Txt } from '../../components/ui';
import { DEVICE_LABELS, PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { readDeviceInfo } from '../../services/deviceInfo';
import { importMedia, removeEvidenceFile } from '../../services/evidenceFiles';
import { expoPickerPort } from '../../services/expoAdapters';
import { pickMedia } from '../../services/mediaPicker';
import { folderUrlPrefill, retagEvidenceDevice, scenarioTestCasesForProject } from '../../store/scenario';
import { buildRunResults, prepareUpload } from '../../store/scenarioUpload';
import { useStore } from '../../store/StoreProvider';
import { makeStyles } from '../../theme/ThemeProvider';
import type { AttachmentFailureDetail, TcSendItem } from '../../services/confluencePublish';
import type { ConfluenceStatus } from '../../types/confluence';
import type { EvidenceItem, RunResult, RunTestCaseResult } from '../../types/scenario';
import type { Session } from '../../types/session';
import { tcNumber } from '../../utils/confluenceBody';
import { parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { haptic } from '../../utils/haptics';
import { nextId } from '../../utils/ids';
import { setOperationBusy } from '../../utils/operationBusy';
import { runOnce } from '../../utils/singleFlight';

export type RunDraft = Record<string, RunTestCaseResult>;

type Props = {
  projectId: string;
  /** Draft hasil yang dimiliki ScenarioFlow (kunci: id test case). */
  results: RunDraft;
  onResultsChange: (next: RunDraft) => void;
  /** Sesi BRIAM tester; dipakai untuk publikasi. */
  session: Session;
  /** Nama tampilan tester dari fetchDisplayName; null bila tidak ada. */
  testerDisplayName: string | null;
  /** ScenarioFlow mengabaikan tombol back selama upload berjalan. */
  onBusyChange: (busy: boolean) => void;
  /** "Tutup" setelah upload selesai (tombol Tutup setelah ada hasil publish). */
  onClose: () => void;
  /** Opsional. Aksi tombol back AppBar (mis. dengan dialog buang draft). Default: onClose. */
  onBack?: () => void;
};

/** `message` berasal dari service (lewat tm); `messageKey` adalah kunci i18n milik layar ini. */
type Outcome = {
  status: ConfluenceStatus;
  message?: string;
  messageKey?: string;
  pageUrl?: string;
  /** Lampiran yang gagal pada publikasi ini (nama berkas dan jenis kegagalan). */
  failures?: AttachmentFailureDetail[];
};

function failureKindKey(f: AttachmentFailureDetail): string {
  return f.empty ? 'sc.run.attachKind.file_empty' : `sc.run.attachKind.${f.kind}`;
}

/**
 * Kirim evidence per TC diizinkan selain saat upload berjalan. Setelah "Selesai & Upload", hanya bila
 * publikasi tidak membuat atau mengisi halaman (not_sent atau failed), sehingga lampiran tidak terkirim dua kali.
 */
function canSendEvidence(uploading: boolean, uploaded: boolean, outcome: Outcome | null): boolean {
  if (uploading) return false;
  if (!uploaded) return true;
  return outcome !== null && (outcome.status === 'not_sent' || outcome.status === 'failed');
}

export default function ScenarioRunScreen({
  projectId,
  results,
  onResultsChange,
  session,
  testerDisplayName,
  onBusyChange,
  onClose,
  onBack,
}: Props) {
  const { state, confirmRun, publishRun, sendTcEvidence } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const s = useStyles();
  const testCases = scenarioTestCasesForProject(state, projectId);
  const project = state.projects.find((p) => p.id === projectId);

  // Salinan terbaru draft agar operasi async tidak memakai data usang.
  const resultsRef = useRef<RunDraft>(results);
  resultsRef.current = results;
  const counterRef = useRef(0);
  const mountedRef = useRef(true);

  // Beberapa dropdown boleh terbuka bersamaan.
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<EvidenceItem | null>(null);
  // Link folder Confluence (Req 13.3). Nilai awal dari project atau nilai terakhir per produk;
  // dibaca oleh tombol "Selesai & Upload" (task 7.1) lewat prepareUpload(folderUrl).
  const [folderUrl, setFolderUrl] = useState<string>(() => (project ? folderUrlPrefill(state, project) : ''));

  // Selesai & Upload (task 7.1). `uploading` menonaktifkan tombol; `uploaded` mencegah run ganda.
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  // Hasil publish; setelah terisi, tombol Tutup menggantikan tombol upload.
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Guard runOnce: memblokir ketukan kedua sebelum re-render menonaktifkan tombol (D16).
  const submittingRef = useRef(false);

  // Kirim evidence ke halaman SC yang sudah ada (Requirement 15.7 sampai 15.10). Nomor TC mulai 1.
  // sendingRef mencegah dua pengiriman berjalan bersamaan sebelum render ulang.
  const [sendingNos, setSendingNos] = useState<number[]>([]);
  const [sendingAll, setSendingAll] = useState(false);
  const [sendNotes, setSendNotes] = useState<Record<string, string>>({});
  const [sendError, setSendError] = useState<string | null>(null);
  const sendingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const productApp = PRODUCT_APPS.find((a) => a.id === project?.productId);

  function entryFor(tcId: string): RunTestCaseResult {
    return resultsRef.current[tcId] ?? { scenarioTestCaseId: tcId, result: null, evidence: [] };
  }

  function commitEntry(tcId: string, entry: RunTestCaseResult) {
    const next = { ...resultsRef.current, [tcId]: entry };
    resultsRef.current = next;
    onResultsChange(next);
  }

  function setMessage(tcId: string, message: string | null) {
    if (!mountedRef.current) return;
    setMessages((prev) => {
      const next = { ...prev };
      if (message) next[tcId] = message;
      else delete next[tcId];
      return next;
    });
  }

  function toggle(tcId: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(tcId)) next.delete(tcId);
      else next.add(tcId);
      return next;
    });
  }

  function newEvidenceId(): string {
    const used = new Set<string>();
    Object.values(resultsRef.current).forEach((r) => r.evidence.forEach((e) => used.add(e.id)));
    state.projectRuns.forEach((run) => run.results.forEach((r) => r.evidence.forEach((e) => used.add(e.id))));
    let id = nextId('EVD', { now: Date.now(), counter: counterRef.current });
    counterRef.current += 1;
    while (used.has(id)) {
      id = nextId('EVD', { now: Date.now(), counter: counterRef.current });
      counterRef.current += 1;
    }
    return id;
  }

  async function addEvidence(tcId: string, source: EvidenceSource, device: string) {
    if (!device) {
      setMessage(tcId, t('sc.run.needDevice'));
      return;
    }
    setMessage(tcId, null);
    setBusyId(tcId);
    try {
      const picked = await pickMedia(expoPickerPort, source);
      if (picked.status === 'cancelled') return;
      if (picked.status !== 'picked') {
        setMessage(tcId, tm(picked.message));
        return;
      }
      const copied = await importMedia(picked.uri, picked.type);
      if (!copied.ok) {
        setMessage(tcId, tm(copied.message));
        return;
      }
      const item: EvidenceItem = {
        id: newEvidenceId(),
        testCaseId: tcId,
        type: picked.type,
        uri: copied.uri,
        device,
        capturedAt: new Date().toISOString(),
        deviceInfo: readDeviceInfo(productApp?.name),
      };
      const entry = entryFor(tcId);
      commitEntry(tcId, { ...entry, evidence: [...entry.evidence, item] });
      snackbar.show(t('sc.snack.evidenceAdded'));
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  }

  async function removeEvidence(tcId: string, evidenceId: string) {
    const entry = entryFor(tcId);
    const item = entry.evidence.find((e) => e.id === evidenceId);
    commitEntry(tcId, { ...entry, evidence: entry.evidence.filter((e) => e.id !== evidenceId) });
    if (!item) return;
    await removeEvidenceFile(item.uri);
    snackbar.show(t('sc.snack.evidenceDeleted'));
  }

  function changeDevice(tcId: string, evidenceId: string, device: string) {
    // Label di luar daftar mengembalikan daftar yang sama, sehingga tidak ada perubahan.
    const list = Object.values(resultsRef.current);
    const updated = retagEvidenceDevice(list, tcId, evidenceId, device, DEVICE_LABELS);
    if (updated === list) return;
    const next: RunDraft = { ...resultsRef.current };
    for (const r of updated) next[r.scenarioTestCaseId] = r;
    resultsRef.current = next;
    onResultsChange(next);
    snackbar.show(t('sc.snack.evidenceDeviceChanged'));
  }

  /** Teks hasil satu TC. Lampiran yang gagal ditulis per berkas, dengan jenis kegagalannya. */
  function sendItemText(item: TcSendItem): string {
    switch (item.status) {
      case 'sent':
        return t('sc.send.done');
      case 'not_found':
        return t('sc.err.tcNotFound', { tc: tcNumber(item.testCaseNo) });
      case 'no_evidence':
        return t('sc.send.noEvidence');
      default:
        return item.failures
          .map((f) => t('sc.run.attachFailItem', { name: f.filename, kind: t(failureKindKey(f)), code: f.code }))
          .join('\n');
    }
  }

  /**
   * Mengirim evidence satu atau semua TC ke halaman SC. Pencarian TC di halaman dilakukan di service.
   * Selama pengiriman, penanda 'upload' aktif (Penundaan_Sesi). Penanda 'run' tidak diubah.
   */
  async function runSend(testCaseNos: number[], all: boolean) {
    sendingRef.current = true;
    setSendingNos(testCaseNos);
    setSendingAll(all);
    setSendError(null);
    setOperationBusy('upload', true);
    try {
      const prepared = prepareUpload(folderUrl);
      if (!prepared.ok) {
        setSendError(tm(prepared.message));
        return;
      }
      const results = buildRunResults(testCases, resultsRef.current);
      const out = await sendTcEvidence({ projectId, results, folderUrl: prepared.folderUrl, testCaseNos }, session);
      if (!mountedRef.current) return;
      if (!out.ok) {
        setSendError(
          out.reason === 'pageMissing'
            ? t('sc.err.scMissing')
            : out.reason === 'searchFailed'
              ? t('sc.err.scSearchFailed')
              : tm(out.message),
        );
        return;
      }
      const notes: Record<string, string> = {};
      for (const item of out.items) {
        const tc = testCases[item.testCaseNo - 1];
        if (tc) notes[tc.id] = sendItemText(item);
      }
      setSendNotes((prev) => ({ ...prev, ...notes }));
    } catch {
      if (mountedRef.current) setSendError(t('sc.confirm.publishUnexpected'));
    } finally {
      sendingRef.current = false;
      setOperationBusy('upload', false);
      if (mountedRef.current) {
        setSendingNos([]);
        setSendingAll(false);
      }
    }
  }

  function handleSend(testCaseNos: number[], all: boolean) {
    if (sendingRef.current || testCaseNos.length === 0 || !canSendEvidence(uploading, uploaded, outcome)) return;
    void runSend(testCaseNos, all);
  }

  function handleUpload() {
    if (uploaded) return;
    void runOnce(submittingRef, () => runUpload());
  }

  async function runUpload() {
    onBusyChange(true);
    setUploading(true);
    setUploadError(null);

    try {
      const prepared = prepareUpload(folderUrl);
      if (!prepared.ok) {
        haptic.error();
        setUploadError(tm(prepared.message));
        return;
      }

      const runResults = buildRunResults(testCases, resultsRef.current);
      const saved = confirmRun(
        projectId,
        runResults,
        new Date(),
        { personalNumber: session.personalNumber, displayName: testerDisplayName },
        prepared.folderUrl,
      );
      if (!saved.ok) {
        haptic.error();
        const first = Object.values(saved.errors)[0];
        setUploadError(first ? tm(first) : t('sc.confirm.saveFail'));
        return;
      }

      // Run sudah tersimpan; tombol tetap nonaktif agar tidak membuat run kedua.
      if (mountedRef.current) setUploaded(true);
      try {
        const sent = await publishRun(saved.value.id, session);
        if (sent.confluence.status === 'sent') haptic.success();
        if (mountedRef.current) {
          setOutcome({
            status: sent.confluence.status,
            message: sent.message,
            messageKey:
              sent.reason === 'duplicate'
                ? 'sc.err.scDuplicate'
                : sent.reason === 'searchFailed'
                  ? 'sc.err.scSearchFailed'
                  : undefined,
            pageUrl: sent.confluence.pageUrl,
            failures: sent.attachmentFailures,
          });
        }
      } catch {
        if (mountedRef.current) setOutcome({ status: 'failed', messageKey: 'sc.confirm.publishUnexpected' });
      }
    } finally {
      onBusyChange(false);
      if (mountedRef.current) setUploading(false);
    }
  }

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.lbl.scenario')} onBack={onClose} backLabel={t('common.back')} />
        <Content>
          <Notice text={t('sc.run.notFound')} tone="danger" icon="alert-circle-outline" />
        </Content>
      </Screen>
    );
  }

  const total = testCases.length;
  const done = testCases.filter((tc) => entryFor(tc.id).result !== null).length;
  // Link tujuan diperiksa dengan parser link yang sama dengan publikasi (Requirement 15.9).
  const folderCheck = folderUrl.trim() === '' ? null : parseConfluenceFolderUrl(folderUrl);
  const folderError = folderCheck !== null && !folderCheck.ok ? folderCheck.message : null;
  // Kirim tidak boleh berjalan saat upload berjalan atau sudah selesai (run sudah tersimpan).
  const sendBlocked = sendingNos.length > 0 || !canSendEvidence(uploading, uploaded, outcome);

  return (
    <Screen>
      <AppBar
        title={project.title}
        onBack={() => {
          // Selama upload berjalan, back tidak boleh menutup layar. Setelah upload selesai, tutup langsung.
          if (uploading) return;
          if (uploaded) onClose();
          else (onBack ?? onClose)();
        }}
        backLabel={t('common.back')}
      />
      <View style={s.header}>
        <Txt variant="meta" accessible accessibilityLabel={t('sc.run.progressA11y', { done, total })}>
          {t('sc.run.progress', { done, total })}
        </Txt>
        <ProgressBar value={total > 0 ? (done / total) * 100 : 0} />
      </View>

      <Content>
        <Card>
          <Field label={t('sc.confluence.linkLabel')}>
            <Input
              value={folderUrl}
              onChangeText={setFolderUrl}
              editable={!uploading && !uploaded}
              placeholder={t('sc.run.folderPh')}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              accessibilityLabel={t('sc.confluence.linkLabel')}
            />
          </Field>
          {folderError ? <Notice text={tm(folderError)} tone="danger" icon="alert-circle-outline" /> : null}
        </Card>

        {testCases.map((tc, index) => {
          const entry = entryFor(tc.id);
          return (
            <RunTestCaseDropdown
              key={tc.id}
              index={index}
              testCase={tc}
              result={entry.result}
              evidence={entry.evidence}
              expanded={openIds.has(tc.id)}
              onToggle={() => toggle(tc.id)}
              onSetResult={(value: RunResult | null) => commitEntry(tc.id, { ...entry, result: value })}
              onAddEvidence={(source, device) => void addEvidence(tc.id, source, device)}
              onChangeEvidenceDevice={(evidenceId, device) => changeDevice(tc.id, evidenceId, device)}
              onRemoveEvidence={(evidenceId) => void removeEvidence(tc.id, evidenceId)}
              onOpenEvidence={setViewing}
              pickerMessage={messages[tc.id] ?? null}
              pickerBusy={busyId === tc.id}
              onSend={() => handleSend([index + 1], false)}
              sendBusy={sendingNos.includes(index + 1)}
              sendDisabled={sendBlocked}
              sendMessage={sendNotes[tc.id] ?? null}
            />
          );
        })}

        {testCases.length > 0 ? (
          <Button
            label={t('sc.send.all')}
            icon="cloud-upload-outline"
            variant="secondary"
            loading={sendingAll}
            disabled={sendBlocked}
            onPress={() => handleSend(testCases.map((_, i) => i + 1), true)}
          />
        ) : null}
        {sendError !== null && <Notice text={sendError} tone="danger" icon="alert-circle-outline" />}

        {uploadError !== null && <Notice text={uploadError} tone="danger" icon="alert-circle-outline" />}

        {outcome !== null && (
          <Card>
            <ConfluenceBadge status={outcome.status} />
            <Txt variant="body">{outcome.messageKey ? t(outcome.messageKey) : tm(outcome.message ?? '')}</Txt>
            {outcome.failures && outcome.failures.length > 0 ? (
              <View>
                <Txt variant="meta">{t('sc.run.attachFailTitle')}</Txt>
                {outcome.failures.map((f) => (
                  <Txt key={f.filename} variant="small" selectable>
                    {f.status !== undefined
                      ? t('sc.run.attachFailItemStatus', {
                          name: f.filename,
                          kind: t(failureKindKey(f)),
                          status: f.status,
                          code: f.code,
                        })
                      : t('sc.run.attachFailItem', { name: f.filename, kind: t(failureKindKey(f)), code: f.code })}
                  </Txt>
                ))}
              </View>
            ) : null}
            {outcome.pageUrl ? (
              <Txt variant="small" selectable>
                {outcome.pageUrl}
              </Txt>
            ) : null}
          </Card>
        )}

        {outcome === null ? (
          <Button
            label={t('sc.run.upload')}
            loading={uploading}
            loadingLabel={t('sc.run.uploading')}
            onPress={() => void handleUpload()}
            disabled={uploading || uploaded || sendingNos.length > 0}
          />
        ) : (
          <Button label={t('common.close')} onPress={onClose} />
        )}
      </Content>

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  header: {
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
}));
