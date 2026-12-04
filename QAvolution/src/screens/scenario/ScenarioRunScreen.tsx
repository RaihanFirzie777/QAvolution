// src/screens/scenario/ScenarioRunScreen.tsx
// Phase 8 task 6.4: layar run berisi daftar test case sebagai dropdown. Per test case
// tester mengisi status (Pass/Fail/Blocked) dan evidence per device (Android, iOS, Huawei).
// Draft hasil dimiliki ScenarioFlow; layar ini tidak menulis ke store.
// Task 6.5: field "Link folder Confluence". Task 7.x: tombol "Selesai & Upload", hasil publish, dan tombol "Tutup".

import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import EvidenceViewer from '../../components/EvidenceViewer';
import RunTestCaseDropdown, { type EvidenceSource } from '../../components/RunTestCaseDropdown';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Content, Field, Input, Notice, ProgressBar, Screen, Txt } from '../../components/ui';
import { PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { readDeviceInfo } from '../../services/deviceInfo';
import { importMedia, removeEvidenceFile } from '../../services/evidenceFiles';
import { expoPickerPort } from '../../services/expoAdapters';
import { pickMedia } from '../../services/mediaPicker';
import { folderUrlPrefill, scenarioTestCasesForProject } from '../../store/scenario';
import { buildRunResults, prepareUpload } from '../../store/scenarioUpload';
import { useStore } from '../../store/StoreProvider';
import { makeStyles } from '../../theme/ThemeProvider';
import type { AttachmentFailureDetail, TcSendItem } from '../../services/confluencePublish';
import type { EvidenceItem, RunResult, RunTestCaseResult } from '../../types/scenario';
import type { Session } from '../../types/session';
import { tcNumber } from '../../utils/confluenceBody';
import { parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { appendEvidence, evidenceRowsOf } from '../../utils/evidenceDevices';
import { haptic } from '../../utils/haptics';
import { nextId } from '../../utils/ids';
import { setOperationBusy } from '../../utils/operationBusy';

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

function failureKindKey(f: AttachmentFailureDetail): string {
  return f.empty ? 'sc.run.attachKind.file_empty' : `sc.run.attachKind.${f.kind}`;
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
  const { state, confirmRun, sendTcEvidence } = useStore();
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
  // dibaca oleh tombol "Kirim" dan "Kirim semua" lewat prepareUpload(folderUrl).
  const [folderUrl, setFolderUrl] = useState<string>(() => (project ? folderUrlPrefill(state, project) : ''));

  // Kirim evidence ke halaman SC yang sudah ada (Requirement 15.7 sampai 15.10). Nomor TC mulai 1.
  // Layar ini tidak membuat halaman. "Kirim semua" juga menyimpan run sekali (confirmRun) bila project
  // masih Approved, lalu mengirim semua TC. savedRef mencegah run tersimpan dua kali.
  // sendingRef mencegah dua pengiriman berjalan bersamaan sebelum render ulang.
  const [sendingNos, setSendingNos] = useState<number[]>([]);
  const [sendingAll, setSendingAll] = useState(false);
  // Hasil kirim per TC. ok true hanya untuk status sent; pesan itu tampil hijau (Requirement 23).
  const [sendNotes, setSendNotes] = useState<Record<string, { text: string; ok: boolean }>>({});
  const [sendError, setSendError] = useState<string | null>(null);
  const sendingRef = useRef(false);
  const savedRef = useRef(false);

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
    state.projects.forEach((p) => (p.draftResults ?? []).forEach((r) => r.evidence.forEach((e) => used.add(e.id))));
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
      // Capture ditambahkan di ujung kanan baris device-nya (Requirement 33.2). Daftar datar disusun ulang
      // menurut baris device, sehingga setiap device hanya punya satu baris (Requirement 34.1).
      const entry = entryFor(tcId);
      const rows = appendEvidence(evidenceRowsOf(entry.evidence), device, item);
      commitEntry(tcId, { ...entry, evidence: rows.flatMap((row) => row.items) });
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

  /** Teks hasil satu TC. Lampiran yang gagal ditulis per berkas, dengan jenis kegagalannya. */
  function sendItemText(item: TcSendItem): string {
    switch (item.status) {
      case 'sent':
        return t('confluence.evidence.sent');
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
   * Mengirim evidence satu atau semua TC ke halaman SC yang sudah ada. Pencarian dan pembacaan halaman
   * dilakukan di service. "Kirim semua" menyimpan run sekali bila project masih Approved, lalu mengirim.
   * Selama pengiriman, penanda 'upload' aktif (Penundaan_Sesi) dan back ditahan (onBusyChange).
   */
  async function runSend(testCaseNos: number[], all: boolean) {
    sendingRef.current = true;
    setSendingNos(testCaseNos);
    setSendingAll(all);
    setSendError(null);
    setOperationBusy('upload', true);
    onBusyChange(true);
    try {
      const prepared = prepareUpload(folderUrl);
      if (!prepared.ok) {
        haptic.error();
        setSendError(tm(prepared.message));
        return;
      }
      const runResults = buildRunResults(testCases, resultsRef.current);
      // Simpan dan kirim dalam satu klik dicatat sebagai satu entri (Update status), jadi pengiriman tidak dicatat lagi.
      const savedNow = all && !savedRef.current && project?.status === 'Approved';
      if (savedNow) {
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
          setSendError(first ? tm(first) : t('sc.confirm.saveFail'));
          return;
        }
        savedRef.current = true;
      }
      const out = await sendTcEvidence(
        { projectId, results: runResults, folderUrl: prepared.folderUrl, testCaseNos, logActivity: !savedNow },
        session,
      );
      if (!mountedRef.current) return;
      if (!out.ok) {
        haptic.error();
        setSendError(
          out.reason === 'pageMissing'
            ? t('sc.err.scMissing')
            : out.reason === 'searchFailed'
              ? t('sc.err.scSearchFailed')
              : tm(out.message),
        );
        return;
      }
      const notes: Record<string, { text: string; ok: boolean }> = {};
      for (const item of out.items) {
        const tc = testCases[item.testCaseNo - 1];
        if (tc) notes[tc.id] = { text: sendItemText(item), ok: item.status === 'sent' };
      }
      setSendNotes((prev) => ({ ...prev, ...notes }));
      if (out.pageError !== undefined) {
        haptic.error();
        setSendError(t('sc.send.resultFail', { msg: tm(out.pageError) }));
      }
    } catch {
      if (mountedRef.current) setSendError(t('sc.confirm.publishUnexpected'));
    } finally {
      sendingRef.current = false;
      setOperationBusy('upload', false);
      onBusyChange(false);
      if (mountedRef.current) {
        setSendingNos([]);
        setSendingAll(false);
      }
    }
  }

  function handleSend(testCaseNos: number[], all: boolean) {
    if (sendingRef.current || testCaseNos.length === 0) return;
    void runSend(testCaseNos, all);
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
  // Kirim tidak boleh berjalan saat pengiriman lain berjalan.
  const sendBlocked = sendingNos.length > 0;
  // Evidence yang sudah terkirim ke halaman SC (Requirement 37). Disimpan di project, bukan di draft.
  const sentIds: ReadonlySet<string> = new Set(project.sentEvidenceIds ?? []);

  return (
    <Screen>
      <AppBar
        title={project.title}
        wrapTitle
        onBack={() => {
          // Selama pengiriman berjalan, back tidak boleh menutup layar. Setelah run tersimpan, tutup langsung.
          if (sendingRef.current) return;
          if (savedRef.current) onClose();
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
              editable={!sendBlocked}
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
          // Kirim TC ini hanya bila ada evidence yang belum terkirim (Requirement 38).
          const hasUnsent = entry.evidence.some((e) => !sentIds.has(e.id));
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
              onRemoveEvidence={(evidenceId) => void removeEvidence(tc.id, evidenceId)}
              onOpenEvidence={setViewing}
              pickerMessage={messages[tc.id] ?? null}
              pickerBusy={busyId === tc.id}
              onSend={() => handleSend([index + 1], false)}
              sendBusy={sendingNos.includes(index + 1)}
              sendDisabled={sendBlocked || !hasUnsent}
              sendMessage={sendNotes[tc.id]?.text ?? null}
              sendOk={sendNotes[tc.id]?.ok ?? false}
              sentEvidenceIds={sentIds}
            />
          );
        })}

        {sendError !== null && <Notice text={sendError} tone="danger" icon="alert-circle-outline" />}

        {testCases.length > 0 ? (
          <Button
            label={t('sc.send.all')}
            icon="cloud-upload-outline"
            loading={sendingAll}
            disabled={sendBlocked}
            onPress={() => handleSend(testCases.map((_, i) => i + 1), true)}
          />
        ) : null}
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
