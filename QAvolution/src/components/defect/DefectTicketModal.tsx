// Phase 10 (task 35.3, Requirement 36, 37): modal "Create Defect Ticket" berbasis draft.
// Halaman draft: Jira Task Link + Check, Add Defect Ticket, DraftTicketTable, Create Ticket Jira, Cancel.
// Create membuat tiket satu per satu (createDefectIssue + lampiran per tiket), berhenti di galat pertama, dan
// mengeluarkan draft yang berhasil. Selesai semua: halaman hasil (DefectResultPage). Aturan murni ada di
// utils/ticketDraft, defectDraftFlow, defectTicket, defectTicketFlow, defectTicketSession, defectTicketGroup.
// Modal layar penuh terdaftar di tumpukan overlay lewat BackGuard + useBackClosable (pola DefectWizard).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform } from 'react-native';
import { AppBar, Content } from '../ui';
import DefectDraftPage from './DefectDraftPage';
import DefectGenerateStep from './DefectGenerateStep';
import DefectResultPage from './DefectResultPage';
import DraftTicketFormModal from './DraftTicketFormModal';
import DraftTicketViewModal from './DraftTicketViewModal';
import ModalFrame from './ModalFrame';
import { useModalToast } from './ModalToast';
import { useConfirmDialog } from '../useConfirmDialog';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { expoAttachmentUploader, expoScreenshotDownloadPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import type { ClientResult } from '../../services/confluence';
import { createJiraClient, type JiraClient, type JiraLoadPat, type JiraSearchResult } from '../../services/jiraClient';
import type { PickerPort } from '../../services/mediaPicker';
import { defectGroupsOf } from '../../store/defectGroups';
import { createActivityDescription } from '../../store/defectActivity';
import { useStore } from '../../store/StoreProvider';
import { toIsoDate } from '../../utils/calendarGrid';
import { copyText } from '../../utils/clipboard';
import { defaultPriorityName, priorityChoices } from '../../utils/defectChoices';
import {
  batchProgressText,
  canAddDraft,
  cancelAction,
  createdToastCount,
  nextDraftsAfterRun,
  taskLocked,
  type DraftRunResult,
} from '../../utils/defectDraftFlow';
import { confirmSpec } from '../../utils/confirmDialog';
import { screenshotAttachmentMeta } from '../../utils/defectForm';
import { downloadMimeType, isDownloadableUrl, isUsableDownload, type ScreenshotDownloadPort } from '../../utils/defectImportFlow';
import { configErrorKey, resolveTicketConfig } from '../../utils/defectJiraDiscovery';
import type { ProjectTaskOption } from '../../utils/defectScope';
import type { TicketAction } from '../../utils/defectTableActions';
import {
  buildTicketRequest,
  defaultTicketConfig,
  isTicketConfigComplete,
  ticketConfigState,
  ticketFailureMessage,
  type TicketConfig,
} from '../../utils/defectTicket';
import { attachTicketToGroup } from '../../utils/defectTicketGroup';
import { addSessionKey, buildSessionJql, emptySession, removeSessionKey, type TicketSession } from '../../utils/defectTicketSession';
import {
  applyRetryResults,
  buildOutcome,
  resultBackAction,
  retryTargets,
  sendAttachments,
  type AttachmentSender,
  type ResolvedAttachment,
  type TicketOutcome,
  type UploadResult,
} from '../../utils/defectTicketFlow';
import { draftDeleteConfirmSpec } from '../../utils/draftDeleteDialog';
import { nextId } from '../../utils/ids';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import { checkJiraTask } from '../../utils/jiraTaskCheck';
import { setOperationBusy } from '../../utils/operationBusy';
import {
  addDraft,
  canCreateAll,
  draftToForm,
  incompleteCount,
  removeDraft,
  updateDraft,
  type TicketDraftItem,
} from '../../utils/ticketDraft';
import { jiraBrowseUrl } from './defectTone';

/** Jira Task terverifikasi: key, judul, dan teks isian asli. */
export type DefectTicketTask = { key: string; title: string; input: string };

export type DefectTicketModalProps = {
  visible: boolean;
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  /** 'manual' (bawaan) membuka halaman draft; 'generate' membuka halaman "Generate Defect Ticket" (Req 38). */
  entry?: 'manual' | 'generate';
  /** Nilai awal tiap kali modal dibuka: Jira Task yang sudah terverifikasi. */
  initialTask?: DefectTicketTask | null;
  /** Nilai awal tiap kali modal dibuka: draft yang sudah terisi. */
  initialDrafts?: TicketDraftItem[];
  /** Jumlah baris sumber yang dilewati (tanpa Descriptions); tampil sebagai Notice bila > 0. */
  initialSkipped?: number;
  /** Pilihan_Jira_Task (Req 55): project Produk_Aktif yang punya Jira_Task (projectTaskOptions). */
  taskOptions: readonly ProjectTaskOption[];
  /** created = true bila minimal satu tiket berhasil dibuat selama modal terbuka. */
  onClose: (created: boolean) => void;
  /** Hanya untuk tes: pengganti PAT, fetch Jira, pemilih gambar, dan unduhan gambar. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  pickerPort?: PickerPort;
  downloadPort?: ScreenshotDownloadPort;
};

/** Nama penanda operationBusy selama pembuatan tiket berjalan (sama dengan wizard). */
export const DEFECT_TICKET_BUSY_NAME = 'defect';

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

/**
 * Pengirim lampiran ke satu tiket; pesan gagal dari klien (mis. 'HTTP 403: ...') dibawa apa adanya.
 * Uri http(s) (lampiran dari sheet) diunduh dulu ke cache lalu dikirim; berkas cache selalu dihapus.
 */
function attachmentSender(
  client: Pick<JiraClient, 'addAttachment'>,
  issueKey: string,
  port: ScreenshotDownloadPort,
): AttachmentSender {
  return async (file) => {
    if (isDownloadableUrl(file.uri)) {
      let downloaded: Awaited<ReturnType<ScreenshotDownloadPort['download']>>;
      try {
        downloaded = await port.download(file.uri);
      } catch {
        return { ok: false, message: '' };
      }
      if (!isUsableDownload(downloaded)) {
        if (downloaded.uri !== '') await port.remove(downloaded.uri).catch(() => undefined);
        return { ok: false, message: '' };
      }
      try {
        const res = await client.addAttachment({
          issueKey,
          fileUri: downloaded.uri,
          fileName: file.fileName,
          mimeType: downloadMimeType(downloaded, file.mimeType),
        });
        return res.ok ? { ok: true } : { ok: false, message: res.message };
      } finally {
        await port.remove(downloaded.uri).catch(() => undefined);
      }
    }
    const res = await client.addAttachment({ issueKey, fileUri: file.uri, fileName: file.fileName, mimeType: file.mimeType });
    return res.ok ? { ok: true } : { ok: false, message: res.message };
  };
}

// Penghitung id kelompok untuk seluruh sesi, sehingga dua kelompok di milidetik yang sama tetap berbeda.
let groupCounter = 0;
function newGroupId(): string {
  const id = nextId('DG', { now: Date.now(), counter: groupCounter });
  groupCounter += 1;
  return id;
}

/**
 * Mendaftar ke tumpukan overlay. closeTop() menghapus entri sebelum memanggil onBack, jadi bila modal
 * tidak ditutup (sibuk atau menunggu konfirmasi) induk mengganti `key` agar entri didaftarkan lagi.
 */
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

type TaskCheck = { checking: boolean; errorKey: string | null };

/** Hasil penemuan config Jira (Squad dan Priority) untuk satu pembukaan modal. */
type Discovery = { loading: boolean; errorKey: string | null; config: TicketConfig | null };
const DISCOVERY_IDLE: Discovery = { loading: false, errorKey: null, config: null };

/** Galat batch: draft yang gagal, penyebab, dan jumlah tiket yang sudah berhasil. */
type BatchFailure = { title: string; messageKey: string; detail: string | null; created: number };

export default function DefectTicketModal({
  visible,
  personalNumber,
  entry = 'manual',
  initialTask,
  initialDrafts,
  initialSkipped,
  taskOptions,
  onClose,
  loadPat,
  fetchFn,
  pickerPort,
  downloadPort,
}: DefectTicketModalProps) {
  const { t, tm } = useI18n();
  const { state, saveDefectGroup, recordDefectActivity } = useStore();
  // Aksi store lewat ref agar createAll tidak bergantung pada identitas fungsi (Req 44.1).
  const recordActivityRef = useRef(recordDefectActivity);
  recordActivityRef.current = recordDefectActivity;

  const [step, setStep] = useState<'generate' | 'draft' | 'result'>(entry === 'generate' ? 'generate' : 'draft');
  const [generateBusy, setGenerateBusy] = useState(false);
  const [drafts, setDrafts] = useState<TicketDraftItem[]>([]);
  const [skipped, setSkipped] = useState(0);
  const [taskInput, setTaskInput] = useState('');
  const [task, setTask] = useState<DefectTicketTask | null>(null);
  const [check, setCheck] = useState<TaskCheck>({ checking: false, errorKey: null });
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [batchFailure, setBatchFailure] = useState<BatchFailure | null>(null);
  const [outcomes, setOutcomes] = useState<TicketOutcome[]>([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<TicketDraftItem | null>(null);
  const [viewItem, setViewItem] = useState<TicketDraftItem | null>(null);
  const [linkError, setLinkError] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [hasPat, setHasPat] = useState(false);
  const [guardKey, setGuardKey] = useState(0);
  const [session, setSession] = useState(0);
  const [discovery, setDiscovery] = useState<Discovery>(DISCOVERY_IDLE);
  const [configRetry, setConfigRetry] = useState(0);
  // Tiket yang dibuat untuk Jira Task yang sedang dipakai (Req 24.3, 24.6). Dibuang saat modal dibuka atau ditutup.
  const [ticketSession, setTicketSession] = useState<TicketSession>(emptySession);
  const [tableRefresh, setTableRefresh] = useState(0);
  const { toast, show: showToast } = useModalToast();
  const { confirm, dialog } = useConfirmDialog();

  const hostBusyRef = useRef(false);
  const configTokenRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const loadPatRef = useRef(loadPat);
  loadPatRef.current = loadPat;
  const fetchRef = useRef(fetchFn);
  fetchRef.current = fetchFn;
  const downloadRef = useRef(downloadPort);
  downloadRef.current = downloadPort;
  const busyRef = useRef(false);
  const checkingRef = useRef(false);
  const checkTokenRef = useRef(0);
  const createdRef = useRef(false);
  // Jumlah tiket yang dibuat sejak halaman hasil terakhir (untuk notifikasi hijau dan pesan galat batch).
  const runCreatedRef = useRef(0);
  const closingRef = useRef(false);
  const mountedRef = useRef(true);
  // Halaman Generate: ada isian (konfirmasi tutup) dan sedang membaca atau mengimpor.
  const generateDirtyRef = useRef(false);
  const generateBusyRef = useRef(false);

  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;
  const taskRef = useRef(task);
  taskRef.current = task;
  const taskInputRef = useRef(taskInput);
  taskInputRef.current = taskInput;
  const stepRef = useRef(step);
  stepRef.current = step;
  const outcomesRef = useRef(outcomes);
  outcomesRef.current = outcomes;

  // Setiap kali dibuka: sesi baru dengan nilai awal dari props. Disesuaikan saat render (bukan di effect)
  // agar tidak ada kilasan state lama.
  const [seenVisible, setSeenVisible] = useState(false);
  if (visible !== seenVisible) {
    setSeenVisible(visible);
    setTicketSession(emptySession());
    hostBusyRef.current = false;
    if (visible) {
      setStep(entry === 'generate' ? 'generate' : 'draft');
      setGenerateBusy(false);
      generateDirtyRef.current = false;
      generateBusyRef.current = false;
      setDrafts(initialDrafts ?? []);
      setSkipped(initialSkipped ?? 0);
      setTaskInput(initialTask?.input ?? '');
      setTask(initialTask ?? null);
      setCheck({ checking: false, errorKey: null });
      setSubmitting(false);
      setRetrying(false);
      setProgress(null);
      setBatchFailure(null);
      setOutcomes([]);
      setAddOpen(false);
      setEditItem(null);
      setViewItem(null);
      setLinkError(false);
      setCopyError(false);
      setSession((s) => s + 1);
      setDiscovery(DISCOVERY_IDLE);
      createdRef.current = false;
      runCreatedRef.current = 0;
      closingRef.current = false;
      busyRef.current = false;
      checkingRef.current = false;
      checkTokenRef.current += 1;
    }
  }

  const busy = visible && (submitting || retrying || generateBusy);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Penundaan sesi selama sibuk; dilepas saat selesai, saat ditutup, atau saat unmount.
  useEffect(() => {
    if (!busy) return;
    setOperationBusy(DEFECT_TICKET_BUSY_NAME, true);
    return () => setOperationBusy(DEFECT_TICKET_BUSY_NAME, false);
  }, [busy]);

  const loadPatFn = useCallback<JiraLoadPat>(() => {
    const custom = loadPatRef.current;
    return custom ? custom() : jiraCredentials.load(personalNumber);
  }, [personalNumber]);

  // PAT tersimpan menentukan apakah pencarian Assignee tersedia.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    loadPatFn()
      .then((pat) => {
        if (!cancelled) setHasPat(pat !== null && pat.trim() !== '');
      })
      .catch(() => {
        if (!cancelled) setHasPat(false);
      });
    return () => {
      cancelled = true;
    };
  }, [visible, session, loadPatFn]);

  const makeClient = useCallback(
    () =>
      createJiraClient(loadPatFn, (url, init) => (fetchRef.current ?? globalFetch)(url, init), {
        uploader: expoAttachmentUploader,
      }),
    [loadPatFn],
  );
  const assigneeClient = useMemo(() => (hasPat ? makeClient() : null), [hasPat, makeClient]);

  // Penemuan config Jira (field Squad dan nama Priority): sekali per pembukaan modal, atau saat "Coba lagi".
  // Token menolak respons usang bila modal ditutup, dibuka lagi, atau dicoba ulang. Tanpa PAT Jira tidak dipanggil.
  useEffect(() => {
    const token = ++configTokenRef.current;
    if (!visible) return;
    const stale = () => token !== configTokenRef.current || !mountedRef.current;
    void (async () => {
      let pat: string | null = null;
      try {
        pat = await loadPatFn();
      } catch {
        pat = null;
      }
      if (stale()) return;
      if (pat === null || pat.trim() === '') {
        setDiscovery(DISCOVERY_IDLE);
        return;
      }
      setDiscovery({ loading: true, errorKey: null, config: null });
      let next: Discovery;
      try {
        const client = makeClient();
        const [fields, priorities] = await Promise.all([client.listFields(), client.listPriorities()]);
        if (stale()) return;
        if (!fields.ok) {
          next = { loading: false, errorKey: configErrorKey(fields.error, fields.message), config: null };
        } else if (!priorities.ok) {
          next = { loading: false, errorKey: configErrorKey(priorities.error, priorities.message), config: null };
        } else {
          const resolved = resolveTicketConfig(fields.value, priorities.value, defaultTicketConfig());
          next = resolved.ok
            ? { loading: false, errorKey: null, config: resolved.config }
            : { loading: false, errorKey: configErrorKey(resolved.reason), config: null };
        }
      } catch {
        if (stale()) return;
        next = { loading: false, errorKey: 'defect.ticket.config.failed', config: null };
      }
      setDiscovery(next);
    })();
    return () => {
      // Membatalkan respons yang masih berjalan saat dependensi berubah atau unmount.
      configTokenRef.current += 1;
    };
  }, [visible, session, configRetry, loadPatFn, makeClient]);

  const configState = ticketConfigState({
    loading: discovery.loading,
    failed: discovery.errorKey !== null,
    config: discovery.config,
  });
  // Config yang dipakai buildTicketRequest hanya hasil penemuan (bukan bawaan mentah).
  const config: TicketConfig | null = configState === 'ready' ? discovery.config : null;
  const configRef = useRef(config);
  configRef.current = config;
  // Priority bawaan draft baru dari daftar yang sama dengan pilihan di form (cadangan: Medium bila belum dimuat).
  const priorityDefault = defaultPriorityName(priorityChoices(config?.priorityNames));

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    onClose(createdRef.current);
  }, [onClose]);

  /** Back sistem, tombol back AppBar, swipe, dan onRequestClose. */
  const handleBack = () => {
    if (stepRef.current === 'generate') {
      // Halaman Generate: ditutup langsung bila kosong, konfirmasi bila ada isian, diabaikan saat membaca (Req 38.7).
      if (!generateBusyRef.current) {
        if (generateDirtyRef.current) {
          confirm({
            ...confirmSpec(t('defect.draft.generate.leave.title'), t('defect.draft.generate.leave.body'), {
              confirmLabel: t('defect.draft.generate.leave.confirm'),
              cancelLabel: t('defect.draft.generate.leave.stay'),
              tone: 'danger',
            }),
            onConfirm: close,
          });
        } else {
          close();
        }
      }
      setGuardKey((k) => k + 1);
      return;
    }
    const onResult = stepRef.current === 'result';
    const isBusy = busyRef.current || (onResult && hostBusyRef.current);
    // Halaman hasil: konfirmasi "Sudah selesai?" (Req 31); diabaikan saat unggah ulang, Update, atau Hapus berjalan.
    const decision = resultBackAction({ hasResult: onResult, busy: isBusy });
    if (decision === 'confirmFinish') {
      confirm({
        ...confirmSpec(t('defect.ticket.finish.title'), t('defect.ticket.finish.body'), {
          confirmLabel: t('defect.ticket.finish.confirm'),
          cancelLabel: t('defect.ticket.finish.stay'),
        }),
        onConfirm: close,
      });
    } else if (decision === 'closeForm' && cancelAction({ busy: isBusy }) === 'confirm') {
      // Halaman draft: konfirmasi Cancel selalu tampil, juga untuk halaman kosong (Req 36.7).
      confirm({
        ...confirmSpec(t('defect.draft.cancelConfirm.title'), t('defect.draft.cancelConfirm.body'), {
          confirmLabel: t('defect.draft.cancelConfirm.confirm'),
          cancelLabel: t('defect.draft.cancelConfirm.stay'),
          tone: 'danger',
        }),
        onConfirm: () => {
          setDrafts([]);
          close();
        },
      });
    }
    // Entri overlay didaftarkan lagi agar back berikutnya bekerja (dialog, sibuk, atau diabaikan).
    setGuardKey((k) => k + 1);
  };

  const changeTaskInput = (value: string) => {
    if (busyRef.current) return;
    checkTokenRef.current += 1; // membatalkan verifikasi yang sedang berjalan
    checkingRef.current = false;
    setCheck({ checking: false, errorKey: null });
    setTaskInput(value);
    setTask(null);
  };

  /** Verifikasi Jira Task (tombol Check atau blur). `explicit`: tampilkan galat juga untuk isian kosong. */
  const checkTask = async (explicit: boolean) => {
    const input = taskInputRef.current;
    if (busyRef.current || checkingRef.current) return;
    if (taskRef.current !== null) return;
    if (input.trim() === '' && !explicit) return;
    const key = parseJiraIssueKey(input);
    if (key === null) {
      setCheck({ checking: false, errorKey: 'defect.sit.invalid' });
      return;
    }
    const token = ++checkTokenRef.current;
    checkingRef.current = true;
    setCheck({ checking: true, errorKey: null });
    // Urutan PAT, getIssue, decideSitLookup, dan galat lempar ada di utils/jiraTaskCheck (dipakai bersama).
    const checked = await checkJiraTask(input, { loadPat: loadPatFn, client: makeClient });
    const errorKey: string | null = checked.ok ? null : checked.errorKey;
    const found: { key: string; title: string } | null = checked.ok ? { key: checked.key, title: checked.title } : null;
    if (token !== checkTokenRef.current) return; // teks berubah atau modal dibuka ulang
    checkingRef.current = false;
    if (!mountedRef.current) return;
    setCheck({ checking: false, errorKey });
    if (found !== null && taskInputRef.current === input) setTask({ key: found.key, title: found.title, input });
  };

  /** Pilihan_Jira_Task: isi field dengan key opsi lalu periksa seperti tombol Check (Req 55.3). */
  const pickTask = (key: string) => {
    if (busyRef.current) return;
    changeTaskInput(key);
    // State baru belum dirender: ref diisi sekarang agar checkTask membaca key terpilih, bukan isian lama.
    taskInputRef.current = key;
    taskRef.current = null;
    void checkTask(true);
  };

  const onGenerateBusy = useCallback((b: boolean) => {
    generateBusyRef.current = b;
    setGenerateBusy(b);
  }, []);
  const onGenerateDirty = useCallback((d: boolean) => {
    generateDirtyRef.current = d;
  }, []);

  /** Impor berhasil: Jira Task terverifikasi (Jira Task Link terkunci), draft awal, lalu halaman draft (Req 38.3). */
  const onImported = (imported: DefectTicketTask, list: TicketDraftItem[], skippedRows: number) => {
    generateBusyRef.current = false;
    setGenerateBusy(false);
    setCheck({ checking: false, errorKey: null });
    setTaskInput(imported.input);
    setTask(imported);
    setDrafts(list);
    setSkipped(skippedRows);
    setStep('draft');
  };

  const onDraftAction = (item: TicketDraftItem, action: TicketAction) => {
    if (busyRef.current) return;
    if (action === 'view') setViewItem(item);
    else if (action === 'update') setEditItem(item);
    else if (action === 'delete') {
      confirm(draftDeleteConfirmSpec(item.summary, t, () => setDrafts((d) => removeDraft(d, item.id))));
    }
  };

  /** Membuat tiket draft satu per satu; berhenti di galat pertama (Req 37.2 sampai 37.4, 37.7). */
  const createAll = async () => {
    const snapshot = draftsRef.current;
    const discovered = configRef.current;
    const jiraTask = taskRef.current;
    if (busyRef.current || jiraTask === null || discovered === null) return;
    if (!canCreateAll(snapshot, { taskVerified: true, configReady: isTicketConfigComplete(discovered), busy: false })) return;

    busyRef.current = true;
    setSubmitting(true);
    setBatchFailure(null);
    const results: DraftRunResult[] = [];
    const made: TicketOutcome[] = [];
    // Tiket yang berhasil dibuat pada aksi Create ini (untuk satu entri Recent History).
    const createdTickets: { key: string; summary: string }[] = [];
    let failure: BatchFailure | null = null;
    let current: TicketDraftItem | null = null;
    try {
      const client = makeClient();
      const port = downloadRef.current ?? expoScreenshotDownloadPort;
      for (let i = 0; i < snapshot.length; i += 1) {
        if (!mountedRef.current) break;
        const draft = snapshot[i];
        current = draft;
        setProgress({ n: i + 1, total: snapshot.length });
        const form = draftToForm(draft, jiraTask);
        const created = await client.createDefectIssue(buildTicketRequest(form, discovered));
        if (!created.ok) {
          const f = ticketFailureMessage(created.error, created.message);
          failure = { title: draft.summary, messageKey: f.messageKey, detail: f.detail, created: runCreatedRef.current };
          break;
        }
        const issueKey = created.value;
        const items: ResolvedAttachment[] = draft.attachments.map((att, n) => {
          const meta = screenshotAttachmentMeta(att.uri, `${issueKey}-${n + 1}`);
          return {
            uri: att.uri,
            name: meta.fileName,
            mimeType: att.mimeType && att.mimeType.startsWith('image/') ? att.mimeType : meta.mimeType,
          };
        });
        // Lampiran dari sheet: diunduh saat dikirim. URL yang tidak dapat diunduh dihitung sebagai lampiran gagal.
        const unusable: UploadResult[] = [];
        const sheetUrl = typeof draft.attachmentUrl === 'string' ? draft.attachmentUrl.trim() : '';
        if (sheetUrl !== '') {
          if (isDownloadableUrl(sheetUrl)) {
            const meta = screenshotAttachmentMeta(sheetUrl, `${issueKey}-${items.length + 1}`);
            items.push({ uri: sheetUrl, name: meta.fileName, mimeType: meta.mimeType });
          } else {
            unusable.push({ uri: sheetUrl, ok: false, message: '' });
          }
        }
        const uploads = [...(await sendAttachments(attachmentSender(client, issueKey, port), items)), ...unusable];
        const outcome = buildOutcome(issueKey, uploads);
        made.push(outcome);
        createdTickets.push({ key: issueKey, summary: draft.summary });
        results.push({ id: draft.id, ok: true, key: issueKey, attachmentFailed: outcome.attachmentFailed > 0 });
        createdRef.current = true;
        runCreatedRef.current += 1;
        setTicketSession((s) => addSessionKey(s, jiraTask.key, issueKey));
        // Key asli disimpan ke Defect_Group Jira Task (Req 17.12). Tidak pernah menyimpan key palsu.
        try {
          const saved = attachTicketToGroup(
            defectGroupsOf(stateRef.current),
            { key: jiraTask.key, title: jiraTask.title },
            {
              jiraKey: issueKey,
              summary: draft.summary.trim(),
              description: draft.description.trim(),
              priority: draft.priority,
              assigneePn: draft.assigneePn,
              attachmentFailed: outcome.attachmentFailed > 0,
            },
            new Date().toISOString(),
            newGroupId,
            toIsoDate(new Date()),
          );
          const group = saved.groups.find((g) => g.id === saved.groupId);
          if (group !== undefined) saveDefectGroup(group);
        } catch {
          // Tiket sudah ada di Jira; kegagalan menyimpan lokal tidak membatalkan hasil.
        }
      }
    } catch {
      failure = {
        title: current?.summary ?? '',
        messageKey: 'defect.error.generic',
        detail: null,
        created: runCreatedRef.current,
      };
    } finally {
      busyRef.current = false;
      // Satu entri per aksi Create, juga bila hanya sebagian berhasil; tanpa tiket berhasil tidak dicatat (Req 44.1, 44.4).
      const activity = createActivityDescription(createdTickets, jiraTask.key);
      if (activity !== null) {
        try {
          recordActivityRef.current('Create defect ticket', activity);
        } catch {
          // Gagal mencatat riwayat tidak boleh mengganggu hasil pembuatan.
        }
      }
      if (mountedRef.current) {
        const remaining = nextDraftsAfterRun(snapshot, results);
        setSubmitting(false);
        setProgress(null);
        setDrafts((cur) => nextDraftsAfterRun(cur, results));
        if (made.length > 0) setOutcomes((prev) => [...prev, ...made]);
        setBatchFailure(failure);
        if (failure === null && remaining.length === 0 && results.length > 0) {
          setStep('result');
          showToast(t('defect.draft.created.toast', { n: createdToastCount(runCreatedRef.current) }));
        }
      }
    }
  };

  /** "Coba unggah lagi": hanya lampiran yang gagal, ke tiket yang sama, tanpa membuat tiket baru (Req 20.5). */
  const retryUploads = async () => {
    const all = outcomesRef.current;
    if (busyRef.current || !all.some((o) => o.attachmentFailed > 0)) return;
    busyRef.current = true;
    setRetrying(true);
    let next: TicketOutcome[] | null = null;
    try {
      const client = makeClient();
      const port = downloadRef.current ?? expoScreenshotDownloadPort;
      const updated: TicketOutcome[] = [];
      for (const o of all) {
        if (o.attachmentFailed === 0) {
          updated.push(o);
          continue;
        }
        const results = await sendAttachments(attachmentSender(client, o.key, port), retryTargets(o.failedAttachments));
        updated.push(applyRetryResults(o, results));
      }
      next = updated;
    } catch {
      next = null;
    } finally {
      busyRef.current = false;
      if (mountedRef.current) {
        setRetrying(false);
        if (next !== null) setOutcomes(next);
      }
    }
  };

  const addMore = () => {
    if (busyRef.current) return;
    setStep('draft');
    setBatchFailure(null);
    setLinkError(false);
    setCopyError(false);
    runCreatedRef.current = 0;
  };

  /** Satu-satunya tautan di modal: membuka Jira Task (Req 25.3). */
  const openTask = (taskKey: string) => {
    setLinkError(false);
    Linking.openURL(jiraBrowseUrl(taskKey)).catch(() => {
      if (mountedRef.current) setLinkError(true);
    });
  };

  /** Menyalin tautan Jira Task; hijau "Link disalin" bila berhasil, Notice galat bila gagal (Req 30.2). */
  const copyTaskLink = async (url: string) => {
    setCopyError(false);
    const ok = await copyText(url);
    if (!mountedRef.current) return;
    if (ok) showToast(t('defect.ticket.linkCopied'));
    else setCopyError(true);
  };

  const sessionClient = useMemo(() => makeClient(), [makeClient]);
  const sessionKeys = ticketSession.keys;
  // Objek `load` baru berarti cakupan tabel berubah (kembali ke halaman 1) saat tiket sesi bertambah atau berkurang.
  const loadSessionTickets = useCallback(
    async (startAt: number, maxResults: number): Promise<ClientResult<JiraSearchResult>> => {
      const jql = buildSessionJql(sessionKeys);
      if (jql === null) return { ok: true, value: { total: 0, issues: [] } };
      return sessionClient.searchIssues({ jql, startAt, maxResults });
    },
    [sessionKeys, sessionClient],
  );
  const reloadTable = useCallback(() => setTableRefresh((n) => n + 1), []);
  const dropSessionKey = useCallback((key: string) => setTicketSession((s) => removeSessionKey(s, key)), []);
  const onHostBusy = useCallback((b: boolean) => {
    hostBusyRef.current = b;
  }, []);

  const taskVerified = task !== null;
  const locked = taskLocked({ draftCount: drafts.length, createdCount: ticketSession.keys.length, taskVerified });
  const canCreate = canCreateAll(drafts, {
    taskVerified,
    configReady: config !== null && isTicketConfigComplete(config),
    busy,
  });
  const incomplete = incompleteCount(drafts);
  const hint = incomplete > 0 ? t('defect.draft.incompleteHint', { n: incomplete }) : null;
  const failureText =
    batchFailure === null
      ? null
      : t('defect.draft.failed', {
          title: batchFailure.title.trim() === '' ? '-' : batchFailure.title.trim(),
          reason:
            batchFailure.detail !== null
              ? `${t(batchFailure.messageKey)} (${tm(batchFailure.detail)})`
              : t(batchFailure.messageKey),
          n: batchFailure.created,
        });
  const failedAttachments = outcomes.flatMap((o) => o.failedAttachments);

  // Judul AppBar: judul issue Jira Task (atau key bila judul kosong) setelah terverifikasi.
  const appBarTitle =
    step === 'generate'
      ? t('defect.draft.generate.title')
      : task !== null
        ? task.title.trim() || task.key
        : t('defect.ticket.title');

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={handleBack}>
      {visible ? <BackGuard key={guardKey} onBack={handleBack} /> : null}
      <ModalFrame>
        <AppBar title={appBarTitle} onBack={busy ? undefined : handleBack} backLabel={t('defect.wiz.shell.back')} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          {visible ? (
            <Content keyboardShouldPersistTaps="handled">
              {step === 'generate' ? (
                <DefectGenerateStep
                  key={`generate-${session}`}
                  personalNumber={personalNumber}
                  client={assigneeClient}
                  priorityNames={config?.priorityNames ?? []}
                  taskOptions={taskOptions}
                  waitingConfig={discovery.loading}
                  onBusyChange={onGenerateBusy}
                  onDirtyChange={onGenerateDirty}
                  onImported={onImported}
                  onCancel={handleBack}
                  loadPat={loadPat}
                  fetchFn={fetchFn}
                />
              ) : step === 'result' && task !== null ? (
                <DefectResultPage
                  personalNumber={personalNumber}
                  taskKey={task.key}
                  client={sessionClient}
                  loadSessionTickets={loadSessionTickets}
                  tableRefresh={tableRefresh}
                  onTableChanged={reloadTable}
                  onTicketDeleted={dropSessionKey}
                  notify={showToast}
                  onHostBusy={onHostBusy}
                  failedCount={failedAttachments.length}
                  failedAttachments={failedAttachments}
                  retrying={retrying}
                  busy={busy}
                  copyError={copyError}
                  linkError={linkError}
                  onCopyLink={() => void copyTaskLink(jiraBrowseUrl(task.key))}
                  onOpenTask={() => openTask(task.key)}
                  onRetryUploads={() => void retryUploads()}
                  onAddMore={addMore}
                  onDone={close}
                  loadPat={loadPat}
                  fetchFn={fetchFn}
                />
              ) : (
                <DefectDraftPage
                  taskInput={taskInput}
                  onTaskInputChange={changeTaskInput}
                  onCheck={() => void checkTask(true)}
                  taskOptions={taskOptions}
                  onPickTask={pickTask}
                  onTaskBlur={() => void checkTask(false)}
                  checking={check.checking}
                  taskErrorKey={check.errorKey}
                  task={task}
                  locked={locked}
                  copyError={copyError}
                  onCopyLink={() => task !== null && void copyTaskLink(jiraBrowseUrl(task.key))}
                  busy={busy}
                  canAdd={canAddDraft({ taskVerified, busy })}
                  onAdd={() => setAddOpen(true)}
                  drafts={drafts}
                  onDraftAction={onDraftAction}
                  skipped={skipped}
                  configState={configState}
                  configErrorKey={discovery.errorKey}
                  onRetryConfig={() => setConfigRetry((n) => n + 1)}
                  canCreate={canCreate}
                  hint={hint}
                  progressText={progress !== null ? batchProgressText(progress.n, progress.total, t) : null}
                  failureText={failureText}
                  onCreate={() => void createAll()}
                  onCancel={handleBack}
                />
              )}
            </Content>
          ) : null}
        </KeyboardAvoidingView>
        {toast}
      </ModalFrame>
      <DraftTicketFormModal
        visible={visible && addOpen}
        mode="add"
        config={config}
        assigneeClient={assigneeClient}
        priorityDefault={priorityDefault}
        pickerPort={pickerPort}
        onSave={(item) => {
          setDrafts((d) => addDraft(d, item));
          setAddOpen(false);
        }}
        onClose={() => setAddOpen(false)}
      />
      <DraftTicketFormModal
        visible={visible && editItem !== null}
        mode="edit"
        initial={editItem ?? undefined}
        config={config}
        assigneeClient={assigneeClient}
        priorityDefault={priorityDefault}
        pickerPort={pickerPort}
        onSave={(item) => {
          setDrafts((d) => updateDraft(d, item.id, item));
          setEditItem(null);
        }}
        onClose={() => setEditItem(null)}
      />
      <DraftTicketViewModal visible={visible && viewItem !== null} item={viewItem} onClose={() => setViewItem(null)} />
      {dialog}
    </Modal>
  );
}
