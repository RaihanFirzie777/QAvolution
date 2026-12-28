// src/screens/scenario/ScenarioImportScreen.tsx
// Phase 8: layar Tombol_Generate (Revisi R1, Requirement 1, 2, 3, 5, 19.2, 19.3).
//
// - Form project di atas: judul, produk BRImo atau Qita, dan folder Confluence (semuanya wajib, Requirement 43.3).
// - Epic dan Jira Task (Phase 12, Requirement 49.7) diperiksa saat menyimpan, sebelum createProjectFromImport.
// - Dua sumber impor (file CSV atau link Google Sheets) tersedia setelah form valid.
// - Impor sukses hanya menampilkan Hasil_Impor. Store belum dipanggil pada tahap ini.
// - "Lanjut ke review" memanggil createProjectFromImport: project Draft dan test case
//   disimpan bersamaan, lalu review dibuka. Impor gagal tidak memanggil store.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import FileReadyCard from '../../components/FileReadyCard';
import JiraTaskField from '../../components/JiraTaskField';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Chip, Content, Field, Input, Notice, Screen, SectionLabel, Stats, Txt } from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useI18n } from '../../i18n/I18nProvider';
import { pickCsvText } from '../../services/csvFilePicker';
import { expoCsvPickerPort } from '../../services/expoAdapters';
import { fetchSpreadsheetCsv } from '../../services/spreadsheetFetch';
import { useStore } from '../../store/StoreProvider';
import type { Session } from '../../types/session';
import { screenScope } from '../../utils/coachmark';
import { haptic } from '../../utils/haptics';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { browserJiraFetch, checkJiraEpicLink } from '../../utils/jiraEpicCheck';
import { parseJiraEpicLink } from '../../utils/jiraEpicLink';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import { checkJiraTask, jiraTaskCheckDeps } from '../../utils/jiraTaskCheck';
import type { FileReadySource } from '../../utils/fileReadyModel';
import {
  importCsvText,
  initialImportProductId,
  type HeaderFound,
  validateImportForm,
  type ImportedCaseDraft,
  type ImportFormErrors,
  type ImportSummary,
} from '../../utils/scenarioImport';
import { setOperationBusy } from '../../utils/operationBusy';
import { runOnce } from '../../utils/singleFlight';
import { parseSpreadsheetLink } from '../../utils/spreadsheetLink';

export type ScenarioImportScreenProps = {
  /** Sesi aktif. Dipakai untuk membaca PAT Jira saat memeriksa link epic dan PAT Confluence saat menautkan SC. */
  session?: Session | null;
  /** Dipanggil setelah project dan test case tersimpan. Flow membuka review. */
  onImported: (projectId: string) => void;
  /** Dipanggil setelah Simpan ke Draft berhasil; flow menutup ke Dashboard tanpa membuka review. */
  onSavedDraft?: () => void;
  /** Menutup layar tanpa perubahan. */
  onCancel: () => void;
};

/** Hasil impor yang lolos pemeriksaan, menunggu "Lanjut ke review". */
type PendingImport = { drafts: ImportedCaseDraft[]; summary: ImportSummary };

/** Sumber yang sudah berhasil dibaca dan diimpor. Dasar kartu "File siap" (Req 20.1, 20.2). */
type ReadyFile = { source: FileReadySource; summary: ImportSummary };

/** Aksi yang sedang berjalan. Menentukan tombol mana yang menampilkan indikator loading. */
type BusyAction = 'file' | 'link' | 'save' | 'draft';

/** Pesan error impor. `summary` hadir bila tidak ada baris yang diimpor. */
type ImportError = { message: string; missing?: string[]; found?: HeaderFound; summary?: ImportSummary };

const SAVE_FAILED_MESSAGE = 'Data gagal disimpan.';

export default function ScenarioImportScreen({ session, onImported, onSavedDraft, onCancel }: ScenarioImportScreenProps) {
  const { state, createProjectFromImport, linkExistingScForProject } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  // Tur mini saat layar Generate pertama kali dibuka (Phase 11 Part 3 findings).
  const coachScroll = useCoachScroller(screenScope('projectImport'));
  useScreenTour('projectImport', COACH_SCREEN_STEPS.projectImport, true);
  const pn = session ? session.personalNumber : '';

  const [title, setTitle] = useState('');
  // Produk awal dari produk aktif (bila dikenal). Pilihan manual hanya mengisi state lokal ini.
  const [activeAtOpen] = useState(() => initialImportProductId(state.activeProductId, PRODUCT_APPS));
  const [productId, setProductId] = useState<string | null>(activeAtOpen);
  const lockedProduct = useMemo(() => PRODUCT_APPS.find((p) => p.id === activeAtOpen) ?? null, [activeAtOpen]);
  const [folderUrl, setFolderUrl] = useState('');
  const [epicLink, setEpicLink] = useState('');
  // Error link epic tampil di field (Requirement 92.2, 92.3). Hanya diisi saat menyimpan.
  const [epicError, setEpicError] = useState<string | null>(null);
  const [jiraTaskInput, setJiraTaskInput] = useState('');
  // Galat Jira Task dari validasi form dan checkJiraTask berupa kunci i18n (t), sedangkan galat store
  // `jiraTaskKey` berupa pesan (tm). Keduanya tampil di field Jira Task dan hanya diisi saat menyimpan.
  const [jiraTaskErrorKey, setJiraTaskErrorKey] = useState<string | null>(null);
  const [jiraTaskStoreError, setJiraTaskStoreError] = useState<string | null>(null);
  const [checkingTask, setCheckingTask] = useState(false);
  const jiraTaskError = jiraTaskErrorKey
    ? t(jiraTaskErrorKey)
    : jiraTaskStoreError
      ? tm(jiraTaskStoreError)
      : undefined;
  const [linkMode, setLinkMode] = useState(false);
  const [link, setLink] = useState('');
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const busy = busyAction !== null;
  // Penanda operasi untuk SessionGuard (Req 12.16-12.18); dilepas saat selesai atau unmount.
  useEffect(() => {
    if (busyAction === null) return;
    setOperationBusy('import', true);
    return () => setOperationBusy('import', false);
  }, [busyAction]);
  // Guard sinkron untuk runOnce; setBusyAction belum terbaca saat dua ketukan terjadi bersamaan.
  const busyRef = useRef(false);
  const [error, setError] = useState<ImportError | null>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);
  // Kartu "File siap". Diisi hanya setelah baca dan impor berhasil; dihapus bersama `pending`.
  const [ready, setReady] = useState<ReadyFile | null>(null);

  // Form dicek setiap render. Sumber impor hanya aktif bila form valid.
  const form = validateImportForm({ title, productId, confluenceFolderUrl: folderUrl });
  const formErrors: ImportFormErrors = form.ok ? {} : form.errors;
  const formValid = form.ok;

  const fail = (next: ImportError) => {
    haptic.error();
    setError(next);
  };

  // Memeriksa teks CSV. Tidak menyentuh store.
  const showParsed = (text: string, source: FileReadySource) => {
    const out = importCsvText(text, new Set<string>());
    if (out.ok) {
      haptic.success();
      setPending({ drafts: out.drafts, summary: out.summary });
      setReady({ source, summary: out.summary });
      return;
    }
    if (out.reason === 'empty') {
      fail({ message: out.message, summary: out.summary });
      return;
    }
    fail({ message: out.message, missing: out.missing, found: out.reason === 'header' ? out.found : undefined });
  };

  const handlePickFile = () => {
    if (!formValid) return;
    void runOnce(busyRef, async () => {
      setBusyAction('file');
      setError(null);
      setPending(null);
      setReady(null);
      try {
        // Port yang sama, hanya mencatat nama berkas yang dipilih untuk kartu "File siap".
        // pickCsvText tidak mengembalikan nama, dan modulnya tidak diubah.
        let pickedName: string | null = null;
        const port = {
          ...expoCsvPickerPort,
          pick: async () => {
            const asset = await expoCsvPickerPort.pick();
            if (!asset.canceled) pickedName = asset.name;
            return asset;
          },
        };
        const picked = await pickCsvText(port);
        if (picked.kind === 'cancelled') return; // dibatalkan: layar tidak berubah
        if (picked.kind !== 'picked') {
          fail({ message: picked.message });
          return;
        }
        showParsed(picked.text, { kind: 'file', fileName: pickedName });
      } finally {
        setBusyAction(null);
      }
    });
  };

  const handleFetchLink = () => {
    if (!formValid) return;
    void runOnce(busyRef, async () => {
      setBusyAction('link');
      setError(null);
      setPending(null);
      setReady(null);
      try {
        const parsed = parseSpreadsheetLink(link);
        if (!parsed.ok) {
          fail({ message: parsed.message });
          return;
        }
        const fetched = await fetchSpreadsheetCsv(parsed.link);
        if (!fetched.ok) {
          fail({ message: fetched.message });
          return;
        }
        showParsed(fetched.text, { kind: 'link', gid: parsed.link.gid });
      } finally {
        setBusyAction(null);
      }
    });
  };

  const handleSave = (kind: 'save' | 'draft') => {
    if (!pending || !form.ok) return;
    void runOnce(busyRef, async () => {
      setBusyAction(kind);
      try {
        // Link epic wajib sebelum project dibuat (Requirement 92.4). Format dan tipe dicek sebelum store dipanggil.
        const epicFormat = parseJiraEpicLink(epicLink);
        setEpicError(epicFormat.ok ? null : epicFormat.message);
        // Jira Task wajib (Requirement 49.2, 49.7): kosong atau format salah berhenti tanpa request ke Jira.
        const taskFormatKey =
          jiraTaskInput.trim().length === 0
            ? 'sc.new.jiraTaskRequired'
            : parseJiraIssueKey(jiraTaskInput) === null
              ? 'defect.sit.invalid'
              : null;
        setJiraTaskErrorKey(taskFormatKey);
        setJiraTaskStoreError(null);
        if (!epicFormat.ok || taskFormatKey !== null) {
          haptic.error();
          return;
        }
        const check = await checkJiraEpicLink(epicLink, {
          loadPat: () => jiraCredentials.load(pn),
          fetchFn: browserJiraFetch,
        });
        if (check.status === 'invalid') {
          haptic.error();
          setEpicError(check.message);
          return;
        }
        setEpicError(null);
        // Jira Task diperiksa sesudah Epic dan sebelum createProjectFromImport (Requirement 49.3, 49.4, 49.7).
        setCheckingTask(true);
        const task = await checkJiraTask(jiraTaskInput, jiraTaskCheckDeps(pn)).finally(() => setCheckingTask(false));
        if (!task.ok) {
          haptic.error();
          setJiraTaskErrorKey(task.errorKey);
          return;
        }

        const saved = createProjectFromImport(
          {
            title: form.value.title,
            productId: form.value.productId,
            confluenceFolderUrl: form.value.confluenceFolderUrl,
            jiraEpicKey: check.key,
            jiraTaskKey: task.key,
            jiraTaskTitle: task.title,
          },
          pending.drafts,
          kind === 'draft' ? 'draft' : 'create',
        );
        if (!saved.ok) {
          // Galat store `jiraTaskKey` tampil di field Jira Task; galat lain tetap di Notice.
          if (saved.errors.jiraTaskKey) {
            haptic.error();
            setJiraTaskStoreError(saved.errors.jiraTaskKey);
            return;
          }
          fail({ message: Object.values(saved.errors)[0] ?? SAVE_FAILED_MESSAGE });
          return;
        }
        haptic.success();
        // Peringatan PAT atau Jira menggantikan notifikasi sukses, karena layar langsung berpindah.
        if (check.status === 'warning') {
          snackbar.show(check.message);
        } else {
          snackbar.show(t(kind === 'draft' ? 'sc.snack.draftSaved' : 'sc.snack.projectSaved'));
        }
        if (kind === 'draft') onSavedDraft?.();
        else onImported(saved.value.projectId);
        // Phase 11 (Requirement 1.1 sampai 1.4): tautkan ke halaman SC yang sudah ada. Berjalan di latar
        // setelah project tersimpan dan layar berpindah; kegagalan apa pun dilewati tanpa galat.
        if (session) {
          void linkExistingScForProject(saved.value.projectId, session)
            .then((out) => {
              if (out.status === 'linked') snackbar.show(t('sc.snack.scLinkedExisting'));
            })
            .catch(() => undefined);
        }
      } finally {
        setBusyAction(null);
      }
    });
  };

  return (
    <Screen>
      <AppBar title={t('sc.import.title')} onBack={onCancel} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }} {...coachScroll}>
          <CoachTarget id="imp.form">
          <Card style={{ gap: 16 }}>
            <Field label={t('sc.new.titleLabel')} error={formErrors.title ? tm(formErrors.title) : undefined}>
              <Input
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  setPending(null);
                  setReady(null);
                  setError(null);
                }}
                placeholder={t('sc.new.titlePh')}
                editable={!busy}
                invalid={!!formErrors.title}
              />
            </Field>

            <Field label={t('sc.lbl.product')} error={formErrors.productId ? tm(formErrors.productId) : undefined}>
              {lockedProduct ? (
                <Input editable={false} value={lockedProduct.name} />
              ) : (
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {PRODUCT_APPS.map((app) => (
                  <Chip
                    key={app.id}
                    label={app.name}
                    selected={productId === app.id}
                    onPress={() => {
                      if (busyRef.current) return;
                      setProductId(app.id);
                      setPending(null);
                      setReady(null);
                      setError(null);
                    }}
                  />
                ))}
              </View>
              )}
            </Field>

            <Field label={t('sc.new.folder')} error={formErrors.confluenceFolderUrl ? tm(formErrors.confluenceFolderUrl) : undefined}>
              <Input
                value={folderUrl}
                onChangeText={(v) => {
                  setFolderUrl(v);
                  setPending(null);
                  setReady(null);
                  setError(null);
                }}
                placeholder={t('sc.new.folderPh')}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                editable={!busy}
                invalid={!!formErrors.confluenceFolderUrl}
              />
            </Field>

            <Field label={t('sc.new.epic')} error={epicError ? tm(epicError) : undefined}>
              <Input
                value={epicLink}
                onChangeText={(v) => {
                  setEpicLink(v);
                  setEpicError(null);
                }}
                placeholder={t('sc.new.epicPh')}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                editable={!busy}
                invalid={epicError !== null}
              />
            </Field>

            <JiraTaskField
              value={jiraTaskInput}
              onChangeText={(v) => {
                setJiraTaskInput(v);
                setJiraTaskErrorKey(null);
                setJiraTaskStoreError(null);
              }}
              error={jiraTaskError}
              editable={!busy}
            />
          </Card>
          </CoachTarget>

          <Card style={{ gap: 12 }}>
            <SectionLabel text={t('sc.import.source')} />
            <CoachTarget id="imp.file">
              <Button
                label={t('sc.import.file')}
                icon="document-text-outline"
                loading={busyAction === 'file'}
                loadingLabel={t('sc.import.reading')}
                disabled={busy || !formValid}
                onPress={handlePickFile}
              />
            </CoachTarget>
            <CoachTarget id="imp.link">
              <Button
                label={t('sc.import.link')}
                icon="link-outline"
                variant="secondary"
                disabled={busy || !formValid}
                onPress={() => setLinkMode((v) => !v)}
              />
            </CoachTarget>
            {linkMode && formValid && (
              <View style={{ gap: 10 }}>
                <Field label={t('sc.import.linkLabel')} hint={t('sc.import.linkHint')}>
                  <Input
                    value={link}
                    onChangeText={(v) => {
                      setLink(v);
                      setError(null);
                    }}
                    placeholder={t('sc.import.linkPh')}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    editable={!busy}
                  />
                </Field>
                <Button
                  label={t('sc.import.fetch')}
                  icon="cloud-download-outline"
                  loading={busyAction === 'link'}
                  loadingLabel={t('sc.import.fetching')}
                  disabled={busy || link.trim().length === 0}
                  onPress={handleFetchLink}
                />
              </View>
            )}
          </Card>

          {error && (
            <View style={{ gap: 8 }}>
              <Notice text={tm(error.message)} tone="danger" icon="alert-circle-outline" />
              {error.missing && error.missing.length > 0 && (
                <Txt variant="small">{t('sc.import.missing', { cols: error.missing.join(', ') })}</Txt>
              )}
              {error.found && (
                <Txt variant="small">
                  {t('sc.import.found', {
                    delimiter: error.found.delimiter,
                    count: String(error.found.columnCount),
                    cols: error.found.columns.map((c) => `"${c}"`).join(', '),
                  })}
                </Txt>
              )}
              {error.summary && <ImportStats summary={error.summary} flush={false} />}
            </View>
          )}

          {pending && ready && <FileReadyCard source={ready.source} summary={ready.summary} />}

          {pending && (
            <Card style={{ gap: 12 }}>
              <SectionLabel text={t('sc.import.resultTitle')} />
              <ImportStats summary={pending.summary} />
              <Button
                label={t('sc.draft.save')}
                icon="save-outline"
                variant="secondary"
                loading={busyAction === 'draft'}
                loadingLabel={checkingTask ? t('sc.new.jiraTaskChecking') : t('common.saving')}
                disabled={busy}
                onPress={() => handleSave('draft')}
              />
              <Button
                label={t('sc.import.toReview')}
                icon="arrow-forward"
                loading={busyAction === 'save'}
                loadingLabel={checkingTask ? t('sc.new.jiraTaskChecking') : t('sc.import.saving')}
                disabled={busy}
                onPress={() => handleSave('save')}
              />
            </Card>
          )}
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/** Hasil_Impor: jumlah diimpor, dilewati, dan ditolak. */
function ImportStats({ summary, flush }: { summary: ImportSummary; flush?: boolean }) {
  const { t } = useI18n();
  return (
    <Stats
      flush={flush}
      items={[
        { label: t('sc.import.imported'), value: summary.imported, tone: 'ok' },
        { label: t('sc.import.skipped'), value: summary.skipped },
        { label: t('sc.import.rejected'), value: summary.rejected, tone: 'danger' },
      ]}
    />
  );
}
