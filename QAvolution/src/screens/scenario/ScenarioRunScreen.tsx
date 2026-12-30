// src/screens/scenario/ScenarioRunScreen.tsx
// Phase 8 task 6.4: layar run berisi daftar test case sebagai dropdown. Per test case
// tester mengisi status (Pass/Fail/Blocked) dan evidence per device (Android, iOS, Huawei).
// Draft hasil dimiliki ScenarioFlow; layar ini tidak menulis ke store.
// Task 6.5: field "Link folder Confluence". Task 7.x: tombol "Selesai & Upload", hasil publish, dan tombol "Tutup".
// Phase 13 task 76.1 (Requirement 79): card link SC Page, Share, Collaborators, dan Jira Test Set dihapus (ada di
// Detail Project). Yang tersisa: header (counter, Open App, Done, progress), field folder Confluence selama project
// belum punya SC Page, sync bar, daftar TC, dan Kirim Semua.
// Phase 13 Part 2 (Requirement 85.9, 86, 87): `focusTcId` membuka dan menggulir ke TC dari Detail Project; project
// Completed dibuka sebagai Mode_Baca (hanya lihat, cari, dan saring); pencarian (🔍 di AppBar), chip filter status
// dengan jumlah, dan titik status per TC; perubahan status dan evidence menstempel waktu dan pengubah.

import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import EvidenceViewer from '../../components/EvidenceViewer';
import RunTestCaseDropdown, { type EvidenceSource } from '../../components/RunTestCaseDropdown';
import SharedSyncBar from '../../components/SharedSyncBar';
import { useSnackbar } from '../../components/SnackbarProvider';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Content,
  EmptyState,
  Field,
  IconButton,
  Input,
  Notice,
  ProgressBar,
  Screen,
  Tag,
  Txt,
} from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useSharedSync } from '../../hooks/useSharedSync';
import { useI18n } from '../../i18n/I18nProvider';
import { readDeviceInfo } from '../../services/deviceInfo';
import { importMedia, removeEvidenceFile } from '../../services/evidenceFiles';
import { expoPickerPort } from '../../services/expoAdapters';
import { pickMediaAll } from '../../services/mediaPicker';
import { openProductApp } from '../../services/openApp';
import { allRecordedPassOrFail, projectProgress } from '../../store/projectProgress';
import { folderUrlPrefill, scenarioTestCasesForProject } from '../../store/scenario';
import { canShowRunDoneButton, jiraTestLabel } from '../../store/scenarioJira';
import { buildRunResults, prepareUpload } from '../../store/scenarioUpload';
import { useStore } from '../../store/StoreProvider';
import { makeStyles } from '../../theme/ThemeProvider';
import type { AttachmentFailureDetail, TcSendItem } from '../../services/confluencePublish';
import type { EvidenceItem, RunResult, RunTester, RunTestCaseResult } from '../../types/scenario';
import type { Session } from '../../types/session';
import { screenScope } from '../../utils/coachmark';
import { tcNumber } from '../../utils/confluenceBody';
import { confluenceCredentials } from '../../utils/confluenceCredentials';
import { parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { appendEvidence, evidenceRowsOf } from '../../utils/evidenceDevices';
import { toggleOpenId } from '../../utils/accordion';
import { haptic } from '../../utils/haptics';
import { nextId } from '../../utils/ids';
import { lastSentResultOf, needsSend, sendAllTargets, splitStatusOnlyItems } from '../../utils/needsSend';
import { hasUsablePat } from '../../utils/patLock';
import {
  adoptStoredStatuses,
  excludedFromSend,
  showSyncBar,
  splitSendableNos,
  tcSyncMarkers,
} from '../../utils/sharedSyncView';
import { hasUnsentStatusChanges, leaveDecision, revertStatuses, snapshotStatuses } from '../../utils/runLeaveGuard';
import { setOperationBusy } from '../../utils/operationBusy';
import { stampEntry, type ActivityBy } from '../../utils/recentActivity';
import { TC_STATUS_FILTERS, filterTestCaseIds, tcStatusCounts, type TcFilterItem, type TcStatusFilter } from '../../utils/tcFilter';
import { type SendAllMessage, sendAllMessages } from '../../utils/sendAllSummary';
import SendAllConfirmDialog from '../../components/SendAllConfirmDialog';
import { useConfirmDialog } from '../../components/useConfirmDialog';
import { isDeletableSentEvidence, lockedSentEvidenceIds } from '../../store/evidenceDeletion';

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
  /**
   * Opsional. Mendaftarkan penjaga keluar untuk back sistem (Android, gestur). Penjaga mengembalikan true
   * bila back sudah ditangani di sini (pop-up tampil atau back ditahan), false bila boleh keluar.
   */
  onRegisterBackGuard?: (guard: (() => boolean) | null) => void;
  /** Opsional. Phase 13 Part 2 (Requirement 86.1): TC yang dibuka dan digulir saat layar pertama dirender. */
  focusTcId?: string;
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
  onRegisterBackGuard,
  focusTcId,
}: Props) {
  const { state, confirmRun, sendTcEvidence, deleteScEvidence, markProjectCompleted } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const { confirm: confirmDialog, dialog: confirmDialogView } = useConfirmDialog();
  // Phase 13 (Requirement 75.10): konfirmasi Done lewat dialog aplikasi.
  const { confirm: confirmComplete, dialog: completeDialog } = useConfirmDialog();
  const s = useStyles();
  const testCases = scenarioTestCasesForProject(state, projectId);
  const project = state.projects.find((p) => p.id === projectId);
  // Tur mini saat layar testing pertama kali dibuka (Phase 11 Part 3 findings). Hook dipanggil sebelum return awal.
  const coachScroll = useCoachScroller(screenScope('run'));
  useScreenTour('run', COACH_SCREEN_STEPS.run, project !== undefined);

  // Phase 11 task 8.1: sinkronisasi project tertaut (hook tidak aktif untuk project lain). TC yang tidak ada di
  // halaman atau berbeda dari halaman tidak ikut terkirim ke Confluence (Requirement 2.3).
  const sync = useSharedSync(projectId, session);
  const syncLinked = showSyncBar(project);
  const excludedIds = excludedFromSend(project);
  const excludedCount = testCases.filter((tc) => excludedIds.has(tc.id)).length;

  // Salinan terbaru draft agar operasi async tidak memakai data usang.
  const resultsRef = useRef<RunDraft>(results);
  resultsRef.current = results;

  // Hasil dari halaman SC ditulis sinkronisasi ke store; draft layar ini (milik ScenarioFlow) ikut disamakan.
  // Perubahan lokal sudah tersimpan ke store bersamaan, jadi hanya hasil dari halaman yang terbawa di sini.
  const storedDraft = project?.draftResults;
  useEffect(() => {
    if (!syncLinked) return;
    const { next, adopted } = adoptStoredStatuses(
      resultsRef.current,
      storedDraft,
      testCases.map((tc) => tc.id),
    );
    if (adopted.length === 0) return;
    // Hasil dari halaman bukan perubahan yang belum terkirim: kondisi dasar ikut berubah (Requirement 105.1).
    const base = baselineRef.current;
    if (base && base.projectId === projectId) {
      base.entries = { ...base.entries, ...Object.fromEntries(adopted.map((id) => [id, snapshotStatuses({ [id]: next[id] })[id]])) };
    }
    resultsRef.current = next;
    onResultsChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedDraft, syncLinked]);
  const counterRef = useRef(0);
  const mountedRef = useRef(true);

  // Paling banyak satu dropdown terbuka (Requirement 53). Hasil, catatan, dan evidence disimpan
  // di draft induk per TC, jadi tidak hilang saat dropdown ditutup oleh pembukaan TC lain.
  // Phase 13 Part 2 (Requirement 86.1): TC dari Detail Project terbuka sejak render pertama.
  const [openId, setOpenId] = useState<string | null>(focusTcId ?? null);
  const focusScrolledRef = useRef(false);
  // Phase 13 Part 2 (Requirement 86.2): project Completed hanya bisa dilihat, dicari, dan disaring.
  const readOnly = project?.status === 'Completed';
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  // Phase 13 Part 2 (Requirement 87.1, 87.2): pencarian dan filter status. Filter selalu mulai dari Semua.
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TcStatusFilter>('all');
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
  // Penghapusan evidence terkirim dari Confluence (Phase 11 task 16.1). Berbagi penanda sibuk dengan pengiriman:
  // tidak berjalan bersamaan dengan kirim, dan satu penghapusan pada satu waktu.
  const [deleting, setDeleting] = useState<{ tcId: string; evidenceId: string } | null>(null);
  const deletingRef = useRef(false);
  // Nomor TC yang akan dikirim "Update and Send All" (hasil sendAllTargets saat tombol ditekan). null = dialog tertutup.
  const [sendAllConfirmNos, setSendAllConfirmNos] = useState<number[] | null>(null);
  const savedRef = useRef(false);

  // Kondisi dasar status TC: yang terakhir tersimpan atau terkirim (Requirement 105.1). Diambil sekali
  // per project; hanya pengiriman berhasil yang memperbaruinya, bukan perubahan status oleh user.
  const baselineRef = useRef<{ projectId: string; entries: RunDraft } | null>(null);
  if (baselineRef.current === null || baselineRef.current.projectId !== projectId) {
    baselineRef.current = { projectId, entries: snapshotStatuses(results) };
  }
  const leavingRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const productApp = PRODUCT_APPS.find((a) => a.id === project?.productId);

  // Tujuan kirim: tautan SC Page bila project sudah punya halaman SC (Req 44.2), selain itu link folder Confluence
  // yang diisi di field folder. Field folder hanya tampil selama belum ada SC Page (Phase 13, Requirement 79.2, 79.3).
  const scPageUrl = project?.scPage?.pageUrl?.trim() ?? '';
  const hasScPage = scPageUrl !== '';
  const linkUrl = hasScPage ? scPageUrl : folderUrl;

  // "Open app again" di header: galat lewat snackbar.
  async function reopenApp() {
    if (!productApp) {
      snackbar.show(t('sc.run.productMissing'));
      return;
    }
    const out = await openProductApp(productApp);
    if (!out.ok && mountedRef.current) snackbar.show(tm(out.message));
  }

  // "Done": menandai project selesai (pola completeProject di ProjectDetailScreen). Tidak menyentuh draft,
  // Confluence, atau Jira. Setelah sukses layar ditutup lewat onClose (closeRun di ScenarioFlow).
  const [completing, setCompleting] = useState(false);
  const completingRef = useRef(false);

  function finishRun() {
    if (completingRef.current || sendingRef.current || deletingRef.current) return;
    const tester: RunTester = { personalNumber: session.personalNumber, displayName: testerDisplayName };
    const doComplete = () => {
      if (completingRef.current || sendingRef.current) return;
      completingRef.current = true;
      setCompleting(true);
      try {
        const out = markProjectCompleted(projectId, tester);
        if (out.ok) {
          haptic.success();
          snackbar.show(t('ws.complete.done'));
          onClose();
        } else {
          haptic.error();
        }
      } finally {
        completingRef.current = false;
        if (mountedRef.current) setCompleting(false);
      }
    };
    const progress = projectProgress(state, projectId);
    if (allRecordedPassOrFail(progress)) {
      doComplete();
      return;
    }
    // Phase 13 (Requirement 75.10): konfirmasi lewat dialog aplikasi, bukan dialog sistem.
    confirmComplete({
      title: t('ws.complete.title'),
      message: t('ws.complete.partial', { n: progress.total - progress.pass - progress.fail }),
      confirmLabel: t('ws.complete.button'),
      cancelLabel: t('common.cancel'),
      onConfirm: doComplete,
    });
  }

  function entryFor(tcId: string): RunTestCaseResult {
    return resultsRef.current[tcId] ?? { scenarioTestCaseId: tcId, result: null, evidence: [] };
  }

  function commitEntry(tcId: string, entry: RunTestCaseResult) {
    const next = { ...resultsRef.current, [tcId]: entry };
    resultsRef.current = next;
    onResultsChange(next);
  }

  // Phase 13 Part 2 (Requirement 85.9): perubahan status dan evidence oleh tester menyimpan waktu dan pengubah untuk
  // Recent Activity di Detail Project. Hasil yang diadopsi dari halaman SC tidak lewat sini.
  function stamp(entry: RunTestCaseResult): RunTestCaseResult {
    const by: ActivityBy = { pn: session.personalNumber, name: testerDisplayName };
    return stampEntry(entry, by, new Date());
  }

  function setResult(tcId: string, value: RunResult | null) {
    if (readOnlyRef.current) return;
    commitEntry(tcId, stamp({ ...entryFor(tcId), result: value }));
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
    setOpenId((prev) => toggleOpenId(prev, tcId));
  }

  // Requirement 86.1: gulir sekali ke TC fokus setelah posisinya diketahui (y relatif terhadap isi ScrollView).
  function scrollToFocus(y: number) {
    if (focusScrolledRef.current) return;
    focusScrolledRef.current = true;
    requestAnimationFrame(() => coachScroll.scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }));
  }

  // Requirement 87.1: tombol tutup menutup kolom pencarian dan mengosongkannya.
  function closeSearch() {
    setSearchOpen(false);
    setQuery('');
  }

  function resetFilter() {
    setStatusFilter('all');
    setQuery('');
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
    if (readOnlyRef.current) return;
    if (!device) {
      setMessage(tcId, t('sc.run.needDevice'));
      return;
    }
    setMessage(tcId, null);
    setBusyId(tcId);
    try {
      const picked = await pickMediaAll(expoPickerPort, source);
      if (picked.status === 'cancelled') return;
      if (picked.status !== 'picked') {
        setMessage(tcId, tm(picked.message));
        return;
      }
      // Setiap aset yang dipilih disalin dan dijadikan evidence baru untuk device ini. Aset yang gagal
      // disalin dilewati, sisanya tetap masuk, lalu pesan kegagalan ditampilkan.
      const deviceInfo = readDeviceInfo(productApp?.name);
      const created: EvidenceItem[] = [];
      let failure: string | null = null;
      for (const media of picked.items) {
        const copied = await importMedia(media.uri, media.type);
        if (!copied.ok) {
          failure = copied.message;
          continue;
        }
        created.push({
          id: newEvidenceId(),
          testCaseId: tcId,
          type: media.type,
          uri: copied.uri,
          device,
          capturedAt: new Date().toISOString(),
          deviceInfo,
        });
      }
      if (picked.rejected) snackbar.show(t('sc.run.imageOnly'));
      if (failure) setMessage(tcId, tm(failure));
      if (created.length > 0) {
        // Capture ditambahkan di ujung kanan baris device-nya (Requirement 33.2). Daftar datar disusun ulang
        // menurut baris device, sehingga setiap device hanya punya satu baris (Requirement 34.1).
        const entry = entryFor(tcId);
        const rows = created.reduce(
          (acc, item) => appendEvidence(acc, device, item),
          evidenceRowsOf(entry.evidence),
        );
        commitEntry(tcId, stamp({ ...entry, evidence: rows.flatMap((row) => row.items) }));
        snackbar.show(t('sc.snack.evidenceAdded'));
      }
    } finally {
      if (mountedRef.current) setBusyId(null);
    }
  }

  // Hapus lokal: entri draft (tersimpan lewat onResultsChange) dan berkas. Result TC tidak berubah (Requirement 10.7).
  async function removeLocalEvidence(tcId: string, evidenceId: string) {
    const entry = entryFor(tcId);
    const item = entry.evidence.find((e) => e.id === evidenceId);
    commitEntry(tcId, stamp({ ...entry, evidence: entry.evidence.filter((e) => e.id !== evidenceId) }));
    if (!item) return;
    await removeEvidenceFile(item.uri);
    snackbar.show(t('sc.snack.evidenceDeleted'));
  }

  // Evidence belum terkirim dihapus lokal tanpa jaringan. Evidence terkirim yang boleh dihapus (project punya
  // halaman SC dan belum Completed) meminta konfirmasi dahulu, lalu dihapus juga dari Confluence.
  async function removeEvidence(tcId: string, evidenceId: string) {
    if (readOnlyRef.current) return;
    if (!isDeletableSentEvidence(project, evidenceId)) {
      await removeLocalEvidence(tcId, evidenceId);
      return;
    }
    if (sendingRef.current || deletingRef.current) return;
    confirmDialog({
      title: t('sc.evdel.title'),
      message: t('sc.evdel.message'),
      confirmLabel: t('sc.evdel.confirm'),
      cancelLabel: t('sc.evdel.cancel'),
      tone: 'danger',
      onConfirm: () => void deleteSentEvidence(tcId, evidenceId),
    });
  }

  /**
   * Menghapus evidence terkirim dari halaman SC, lalu (hanya bila sukses penuh) dari lokal. Gagal apa pun
   * (PAT, jaringan, izin, halaman, pageError): evidence lokal tetap dan pesan galat tampil.
   */
  async function deleteSentEvidence(tcId: string, evidenceId: string) {
    if (sendingRef.current || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting({ tcId, evidenceId });
    setSendNotes((prev) => {
      const next = { ...prev };
      delete next[tcId];
      return next;
    });
    setOperationBusy('upload', true);
    onBusyChange(true);
    const fail = (text: string) => {
      haptic.error();
      snackbar.show(text);
      if (mountedRef.current) setSendNotes((prev) => ({ ...prev, [tcId]: { text, ok: false } }));
    };
    try {
      let patAvailable = false;
      try {
        patAvailable = hasUsablePat(await confluenceCredentials.load(session.personalNumber));
      } catch {
        patAvailable = false;
      }
      if (!patAvailable) {
        fail(t('sc.send.patMissing'));
        return;
      }
      const out = await deleteScEvidence(projectId, { tcId, evidenceIds: [evidenceId] }, session);
      if (!out.ok) {
        fail(t('sc.evdel.failed', { msg: tm(out.message) }));
        return;
      }
      haptic.success();
      await removeLocalEvidence(tcId, evidenceId);
    } catch {
      fail(t('sc.evdel.unexpected'));
    } finally {
      deletingRef.current = false;
      setOperationBusy('upload', false);
      onBusyChange(false);
      if (mountedRef.current) setDeleting(null);
    }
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

  /** Teks snackbar hasil "Update and Send All" (Requirement 44.1), gabungan pesan per bagian. */
  function sendAllText(messages: SendAllMessage[]): string {
    return messages.map((m) => ('tc' in m ? t(m.key, { tc: m.tc }) : t(m.key))).join('; ');
  }

  /**
   * Mengirim evidence satu atau semua TC ke halaman SC yang sudah ada. Pencarian dan pembacaan halaman
   * dilakukan di service. "Kirim semua" menyimpan run sekali bila project masih Approved, lalu mengirim.
   * Selama pengiriman, penanda 'upload' aktif (Penundaan_Sesi) dan back ditahan (onBusyChange).
   */
  async function runSend(testCaseNos: number[], all: boolean): Promise<boolean> {
    sendingRef.current = true;
    setSendingNos(testCaseNos);
    setSendingAll(all);
    setSendError(null);
    setOperationBusy('upload', true);
    onBusyChange(true);
    try {
      const prepared = prepareUpload(linkUrl);
      if (!prepared.ok) {
        haptic.error();
        setSendError(tm(prepared.message));
        if (all) snackbar.show(tm(prepared.message));
        return false;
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
          const saveMessage = first ? tm(first) : t('sc.confirm.saveFail');
          setSendError(saveMessage);
          if (all) snackbar.show(saveMessage);
          return false;
        }
        savedRef.current = true;
      }
      const out = await sendTcEvidence(
        { projectId, results: runResults, folderUrl: prepared.folderUrl, testCaseNos, logActivity: !savedNow },
        session,
      );
      if (!mountedRef.current) return false;
      if (!out.ok) {
        haptic.error();
        const failMessage =
          out.reason === 'pageMissing'
            ? t('sc.err.scMissing')
            : out.reason === 'searchFailed'
              ? t('sc.err.scSearchFailed')
              : tm(out.message);
        setSendError(failMessage);
        if (all) snackbar.show(failMessage);
        return false;
      }
      // TC tanpa evidence baru tetapi punya status: Result ditulis, jadi bukan galat (Requirement 9.3).
      const reported = splitStatusOnlyItems(
        out.items,
        (no) => runResults.find((r) => r.scenarioTestCaseId === testCases[no - 1]?.id)?.result ?? null,
      );
      const notes: Record<string, { text: string; ok: boolean }> = {};
      for (const item of reported.items) {
        const tc = testCases[item.testCaseNo - 1];
        if (!tc) continue;
        notes[tc.id] = {
          text: reported.statusOnlyNos.has(item.testCaseNo) ? t('sc.send.statusSent') : sendItemText(item),
          ok: item.status === 'sent',
        };
      }
      setSendNotes((prev) => ({ ...prev, ...notes }));
      if (out.pageError !== undefined) {
        haptic.error();
        setSendError(t('sc.send.resultFail', { msg: tm(out.pageError) }));
      }
      // Notifikasi hasil "Update and Send All" (Requirement 44.1): sukses, atau bagian dan TC yang gagal.
      if (all) snackbar.show(sendAllText(sendAllMessages(reported.items, out.pageError)));
      if (out.pageError !== undefined) return false;
      // Status yang tampil sekarang sudah dikirim: perbarui kondisi dasar (Requirement 105.1).
      markStatusesSent(testCaseNos, all);
      return true;
    } catch {
      if (mountedRef.current) {
        setSendError(t('sc.confirm.publishUnexpected'));
        if (all) snackbar.show(t('sc.confirm.publishUnexpected'));
      }
      return false;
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

  /**
   * Requirement 77: PAT Confluence harus tersimpan sebelum update atau kirim. Pemeriksaan ini berjalan
   * sebelum confirmRun dan sebelum panggilan jaringan. Tanpa PAT, snackbar tampil dan aksi berhenti.
   */
  async function checkPatThenSend(testCaseNos: number[], all: boolean): Promise<boolean> {
    let available = false;
    try {
      available = hasUsablePat(await confluenceCredentials.load(session.personalNumber));
    } catch {
      available = false;
    }
    if (!available) {
      sendingRef.current = false;
      haptic.error();
      snackbar.show(t('sc.send.patMissing'));
      return false;
    }
    return runSend(testCaseNos, all);
  }

  /** Mengembalikan true bila pengiriman selesai tanpa galat; false bila ditolak, gagal, atau PAT hilang. */
  function handleSend(testCaseNos: number[], all: boolean): Promise<boolean> {
    if (sendingRef.current || deletingRef.current || testCaseNos.length === 0) return Promise.resolve(false);
    // TC yang tidak ada di halaman SC atau berbeda dari halaman tidak ikut terkirim (Requirement 2.3).
    const split = splitSendableNos(testCases, testCaseNos, excludedFromSend(project));
    if (split.sendable.length === 0) {
      haptic.error();
      setSendError(t('sc.sync.noneSendable'));
      return Promise.resolve(false);
    }
    // sendingRef ditandai sejak awal agar klik ganda tidak lolos selama PAT dibaca.
    sendingRef.current = true;
    return checkPatThenSend(split.sendable, all);
  }

  // Kondisi dasar ikut status yang baru terkirim. Kirim satu TC hanya memajukan TC itu.
  function markStatusesSent(testCaseNos: number[], all: boolean) {
    const base = baselineRef.current;
    if (!base) return;
    const shown = snapshotStatuses(resultsRef.current);
    // "Update and Send All" hanya mengirim TC yang berubah, jadi TC lain sudah sama dengan yang terkirim: semua TC
    // yang tidak dikecualikan memajukan kondisi dasar. TC yang dikecualikan tidak pernah terkirim.
    const skip = excludedFromSend(project);
    const advanceNos = all
      ? testCases.map((_, i) => i + 1).filter((no) => !skip.has(testCases[no - 1].id))
      : testCaseNos;
    if (all && advanceNos.length === testCases.length) {
      base.entries = shown;
      return;
    }
    const next = { ...base.entries };
    for (const no of advanceNos) {
      const tc = testCases[no - 1];
      if (!tc) continue;
      const entry = shown[tc.id];
      if (entry) next[tc.id] = entry;
      else delete next[tc.id];
    }
    base.entries = next;
  }

  function leaveNow() {
    // leavingRef membuat penjaga back di ScenarioFlow tidak meminta konfirmasi lagi.
    leavingRef.current = true;
    try {
      (onBack ?? onClose)();
    } finally {
      leavingRef.current = false;
    }
  }

  // Nomor TC yang dikirim "Update and Send All": hanya TC yang needsSend dan tidak dikecualikan (Requirement 9.4, 9.6).
  function currentSendAllNos(): number[] {
    return sendAllTargets({
      testCases,
      resultOf: (tcId) => entryFor(tcId).result,
      evidenceOf: (tcId) => entryFor(tcId).evidence,
      sentIds: new Set(project?.sentEvidenceIds ?? []),
      project,
      excludedIds: excludedFromSend(project),
    });
  }

  // Tombol "Update and Send All" membuka konfirmasi dahulu (Requirement 108.1) dengan jumlah TC yang berubah.
  // Tanpa perubahan: snackbar saja, tanpa dialog dan tanpa panggilan Confluence. Tidak muncul saat mengirim.
  function openSendAllConfirm() {
    if (sendingRef.current || deletingRef.current || sendAllConfirmNos !== null) return;
    const nos = currentSendAllNos();
    if (nos.length === 0) {
      snackbar.show(t('sc.send.noChanges'));
      return;
    }
    setSendAllConfirmNos(nos);
  }

  function confirmSendAll() {
    const nos = sendAllConfirmNos ?? [];
    setSendAllConfirmNos(null);
    void handleSend(nos, true);
  }

  function hasUnsentNow(): boolean {
    // TC yang dikecualikan dari pengiriman tidak pernah terkirim, jadi tidak dihitung sebagai belum terkirim.
    const skip = excludedFromSend(project);
    return hasUnsentStatusChanges(
      baselineRef.current?.entries ?? {},
      resultsRef.current,
      testCases.filter((tc) => !skip.has(tc.id)).map((tc) => tc.id),
    );
  }

  // Penjaga keluar (Requirement 105.2 sampai 105.9). Mengembalikan true bila keluar ditahan atau
  // menunggu pilihan user, false bila layar sudah ditutup lewat onBack/onClose.
  function requestLeave(): boolean {
    if (leavingRef.current) return false;
    // Requirement 86.3: Mode_Baca tidak punya perubahan, jadi back langsung keluar tanpa pop-up.
    if (readOnlyRef.current) {
      leaveNow();
      return false;
    }
    const decision = leaveDecision({ sending: sendingRef.current || deletingRef.current, hasChanges: hasUnsentNow() });
    if (decision === 'hold') return true;
    if (decision === 'leave') {
      leaveNow();
      return false;
    }
    Alert.alert(
      t('sc.leave.title'),
      t('sc.leave.body'),
      [
        {
          text: t('sc.leave.update'),
          onPress: () => {
            // Sama dengan "Update and Send All": hanya TC yang needsSend. Tanpa TC yang perlu dikirim, langsung keluar.
            const nos = currentSendAllNos();
            if (nos.length === 0) {
              leaveNow();
              return;
            }
            void handleSend(nos, true).then((ok) => {
              if (ok) leaveNow();
            });
          },
        },
        {
          text: t('sc.leave.cancel'),
          style: 'cancel',
          onPress: () => {
            const skip = excludedFromSend(project);
            const ids = testCases.filter((tc) => !skip.has(tc.id)).map((tc) => tc.id);
            const reverted = revertStatuses(baselineRef.current?.entries ?? {}, resultsRef.current, ids);
            resultsRef.current = reverted;
            onResultsChange(reverted);
            leaveNow();
          },
        },
      ],
      { cancelable: false },
    );
    return true;
  }

  // Penjaga untuk back sistem: hanya menangani bila perlu menahan atau konfirmasi.
  const requestLeaveRef = useRef(requestLeave);
  requestLeaveRef.current = requestLeave;
  const guardNeededRef = useRef(hasUnsentNow);
  guardNeededRef.current = hasUnsentNow;
  useEffect(() => {
    if (!onRegisterBackGuard) return;
    onRegisterBackGuard(() => {
      if (leavingRef.current || readOnlyRef.current) return false;
      const decision = leaveDecision({
        sending: sendingRef.current || deletingRef.current,
        hasChanges: guardNeededRef.current(),
      });
      if (decision === 'leave') return false;
      requestLeaveRef.current();
      return true;
    });
    return () => onRegisterBackGuard(null);
    // Didaftarkan sekali per mount; versi terbaru fungsi dibaca lewat ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const folderCheck = linkUrl.trim() === '' ? null : parseConfluenceFolderUrl(linkUrl);
  const folderError = folderCheck !== null && !folderCheck.ok ? folderCheck.message : null;
  // Kirim tidak boleh berjalan saat pengiriman lain berjalan.
  // Penghapusan evidence dari Confluence yang sedang berjalan juga memblokir kirim (dan sebaliknya).
  const sendBlocked = sendingNos.length > 0 || deleting !== null;
  // Evidence yang sudah terkirim ke halaman SC (Requirement 37). Disimpan di project, bukan di draft.
  const sentIds: ReadonlySet<string> = new Set(project.sentEvidenceIds ?? []);
  // Tombol hapus terkunci hanya untuk evidence terkirim yang tidak boleh dihapus dari halaman SC (tanpa scPage
  // atau Completed). Evidence terkirim lain boleh dihapus setelah konfirmasi (Phase 11 Requirement 10.1).
  const lockedIds = lockedSentEvidenceIds(project);
  // Phase 13 Part 2 (Requirement 87.2 sampai 87.4): jumlah chip dari status layar; daftar terfilter memakai nomor
  // TC asli (posisi di project).
  const filterItems: TcFilterItem[] = testCases.map((tc, i) => ({ id: tc.id, no: i + 1, tc, result: entryFor(tc.id).result }));
  const counts = tcStatusCounts(filterItems.map((it) => it.result));
  const visibleIds = new Set(filterTestCaseIds(filterItems, statusFilter, query));
  const visible = testCases.map((tc, index) => ({ tc, index })).filter(({ tc }) => visibleIds.has(tc.id));

  return (
    <Screen>
      <AppBar
        title={project.title}
        wrapTitle
        onBack={() => {
          requestLeave();
        }}
        backLabel={t('common.back')}
        right={
          searchOpen ? null : <IconButton icon="search" label={t('sc.run.search.open')} onPress={() => setSearchOpen(true)} />
        }
      />
      <View style={s.header}>
        {searchOpen ? (
          <View style={s.searchRow}>
            <View style={s.searchInput}>
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder={t('sc.run.search.ph')}
                autoFocus
                maxLength={100}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel={t('sc.run.search.open')}
              />
            </View>
            <IconButton icon="close" label={t('sc.run.search.close')} onPress={closeSearch} />
          </View>
        ) : null}
        <CoachTarget id="run.progress">
          <View style={s.headerRow}>
            <View style={s.progressBar}>
              <ProgressBar value={total > 0 ? (done / total) * 100 : 0} />
            </View>
            <Txt variant="meta" accessible accessibilityLabel={t('sc.run.progressA11y', { done, total })}>
              {t('sc.run.progress', { done, total })}
            </Txt>
            {readOnly ? (
              <Tag label={t('sc.run.readOnly')} tone="neutral" />
            ) : (
              <View style={s.headerActions}>
                <Button
                  label={t('sc.run.reopen')}
                  variant="secondary"
                  size="sm"
                  disabled={completing}
                  onPress={() => void reopenApp()}
                />
                {canShowRunDoneButton(project.status) ? (
                  <Button
                    label={t('common.done')}
                    size="sm"
                    disabled={completing || sendBlocked}
                    onPress={finishRun}
                  />
                ) : null}
              </View>
            )}
          </View>
        </CoachTarget>
        <CoachTarget id="run.search">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.chips}>
            {TC_STATUS_FILTERS.map((f) => (
              <Chip
                key={f}
                label={t(`sc.run.filter.${f}`, { n: counts[f] })}
                selected={statusFilter === f}
                onPress={() => setStatusFilter(f)}
              />
            ))}
          </ScrollView>
        </CoachTarget>
      </View>

      <Content {...coachScroll}>
        {syncLinked ? (
          <SharedSyncBar
            projectId={projectId}
            sync={sync}
            testCases={testCases}
            localResultOf={(tcId) => entryFor(tcId).result}
          />
        ) : null}
        {/* Phase 13 (Requirement 79.2): field folder Confluence hanya selama project belum punya SC Page. Link SC Page,
            Share, Collaborators, dan Jira Test Set ada di Detail Project. */}
        {!hasScPage && !readOnly ? (
          <Card>
            <Field label={t('sc.confluence.linkLabel')}>
              <Input
                value={linkUrl}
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
        ) : null}

        {visible.map(({ tc, index }, pos) => {
          const entry = entryFor(tc.id);
          // Kirim TC ini bila ada evidence belum terkirim ATAU status berbeda dari status terakhir yang
          // tersinkron/terkirim (Requirement 9.2). Tidak ada penguncian status atau evidence untuk TC terkirim.
          const canSend = needsSend({
            result: entry.result,
            evidence: entry.evidence,
            sentIds,
            lastSentResult: lastSentResultOf(project, tc.id),
            completed: project.status === 'Completed',
          });
          const row = (
            <RunTestCaseDropdown
              key={tc.id}
              index={index}
              testCase={tc}
              result={entry.result}
              evidence={entry.evidence}
              expanded={openId === tc.id}
              onToggle={() => toggle(tc.id)}
              onSetResult={(value: RunResult | null) => setResult(tc.id, value)}
              onAddEvidence={(source, device) => void addEvidence(tc.id, source, device)}
              onRemoveEvidence={(evidenceId) => void removeEvidence(tc.id, evidenceId)}
              onOpenEvidence={setViewing}
              pickerMessage={messages[tc.id] ?? null}
              pickerBusy={busyId === tc.id}
              onSend={() => handleSend([index + 1], false)}
              sendBusy={sendingNos.includes(index + 1)}
              sendDisabled={sendBlocked || !canSend || excludedIds.has(tc.id)}
              sendMessage={sendNotes[tc.id]?.text ?? null}
              sendOk={sendNotes[tc.id]?.ok ?? false}
              sentEvidenceIds={lockedIds}
              removeDisabled={deleting !== null}
              removing={deleting?.tcId === tc.id}
              jiraTestKey={jiraTestLabel(project, tc.id)}
              syncMarkers={tcSyncMarkers(tc.id, sync)}
              readOnly={readOnly}
            />
          );
          // Hanya test case pertama yang tampil menjadi sasaran tur (run.tc), Requirement 87.4.
          const target =
            pos === 0 ? (
              <CoachTarget key={tc.id} id="run.tc">
                {row}
              </CoachTarget>
            ) : (
              row
            );
          // TC fokus dibungkus View agar posisinya diketahui untuk digulir (Requirement 86.1).
          return tc.id === focusTcId ? (
            <View key={tc.id} onLayout={(e) => scrollToFocus(e.nativeEvent.layout.y)}>
              {target}
            </View>
          ) : (
            target
          );
        })}

        {testCases.length > 0 && visible.length === 0 ? (
          <EmptyState
            body={t('sc.run.filter.empty')}
            action={<Button label={t('sc.run.filter.reset')} variant="secondary" size="sm" onPress={resetFilter} />}
          />
        ) : null}

        {excludedCount > 0 && !readOnly ? (
          <Notice text={t('sc.sync.excluded', { n: excludedCount })} tone="warn" icon="information-circle-outline" />
        ) : null}
        {sendError !== null && !readOnly && <Notice text={sendError} tone="danger" icon="alert-circle-outline" />}

        {/* Kirim Semua tetap memakai semua TC, bukan hanya yang tampil (Requirement 87.6). */}
        {testCases.length > 0 && !readOnly ? (
          <CoachTarget id="run.sendAll">
            <Button
              label={t('sc.send.all')}
              icon="cloud-upload-outline"
              loading={sendingAll}
              disabled={sendBlocked}
              onPress={openSendAllConfirm}
            />
          </CoachTarget>
        ) : null}
      </Content>

      {sendAllConfirmNos !== null ? (
        <SendAllConfirmDialog
          visible
          count={sendAllConfirmNos.length}
          onConfirm={confirmSendAll}
          onCancel={() => setSendAllConfirmNos(null)}
        />
      ) : null}

      {confirmDialogView}
      {completeDialog}

      <EvidenceViewer item={viewing} onClose={() => setViewing(null)} />
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headerActions: { flexDirection: 'row', gap: 8 },
  progressBar: { flex: 1, minWidth: 40 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  searchInput: { flex: 1 },
  chips: { flexDirection: 'row', gap: 8 },
  header: {
    backgroundColor: c.surface,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 10,
  },
}));
