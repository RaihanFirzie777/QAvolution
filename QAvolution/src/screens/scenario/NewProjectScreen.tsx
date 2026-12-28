// src/screens/scenario/NewProjectScreen.tsx
// Phase 4: form "Project Scenario Baru" (R1, R13).
//
// - Produk ditampilkan read-only dari produk aktif.
// - Form hanya untuk project Manual: tidak ada pilihan cara membuat. Mode selalu 'manual'.
// - Link folder Confluence wajib (Requirement 43.3), divalidasi inline oleh parser.
// - "Simpan" memanggil createProject; error per field tampil di bawah input,
//   sukses memanggil onCreated(projectId) untuk lanjut ke langkah `editor`.
import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import JiraTaskField from '../../components/JiraTaskField';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Content, Field, Input, Notice, Screen } from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useI18n } from '../../i18n/I18nProvider';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { Session } from '../../types/session';
import { screenScope } from '../../utils/coachmark';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { haptic } from '../../utils/haptics';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { browserJiraFetch, checkJiraEpicLink } from '../../utils/jiraEpicCheck';
import { parseJiraEpicLink } from '../../utils/jiraEpicLink';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import { checkJiraTask, jiraTaskCheckDeps } from '../../utils/jiraTaskCheck';
import { runOnce } from '../../utils/singleFlight';
export type NewProjectScreenProps = {
  /** Sesi aktif. Dipakai untuk membaca PAT Jira saat memeriksa link epic dan PAT Confluence saat menautkan SC. */
  session?: Session | null;
  /** Produk yang dipakai; default produk aktif di store. */
  productId?: string;
  /** Dipanggil setelah project Draft tersimpan; flow lanjut ke `editor`. */
  onCreated: (projectId: string) => void;
  /** Dipanggil setelah `Simpan ke Draft` berhasil; flow menutup ke Dashboard tanpa membuka editor. */
  onSavedDraft?: () => void;
  /** Opsional: menutup form tanpa menyimpan. */
  onCancel?: () => void;
};
type FieldKey = 'title' | 'mode' | 'frdText' | 'confluenceFolderUrl' | 'jiraEpicLink' | 'jiraTaskKey' | 'productId' | 'form';
type FieldErrors = Partial<Record<FieldKey, string>>;
type SubmitKind = 'continue' | 'draft';
/**
 * Error dari store memakai nama field store. Field epic di layar bernama jiraEpicLink.
 * Galat store `jiraTaskKey` (pesan SCENARIO_MESSAGES) langsung tampil di field Jira Task.
 */
function mapStoreErrors(errors: Record<string, string>): FieldErrors {
  const out: FieldErrors = {};
  for (const [field, message] of Object.entries(errors)) {
    if (field === 'jiraEpicKey') out.jiraEpicLink = message;
    else out[field as FieldKey] = message;
  }
  return out;
}
export function NewProjectScreen({ session, productId, onCreated, onSavedDraft, onCancel }: NewProjectScreenProps) {
  const { state, createProject, linkExistingScForProject } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  // Tur mini saat form pertama kali dibuka (Phase 11 Part 3 findings).
  const coachScroll = useCoachScroller(screenScope('newProject'));
  useScreenTour('newProject', COACH_SCREEN_STEPS.newProject, true);
  const activeId = productId ?? state.activeProductId ?? '';
  const product = useMemo(() => PRODUCT_APPS.find((p) => p.id === activeId) ?? null, [activeId]);
  const pn = session ? session.personalNumber : '';
  const [title, setTitle] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [epicLink, setEpicLink] = useState('');
  const [jiraTaskInput, setJiraTaskInput] = useState('');
  // Galat Jira Task dari validasi form dan checkJiraTask berupa kunci i18n (t), sedangkan galat store
  // `jiraTaskKey` berupa pesan (tm) di `errors`. Keduanya tampil di field Jira Task.
  const [jiraTaskErrorKey, setJiraTaskErrorKey] = useState<string | null>(null);
  const [checkingTask, setCheckingTask] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState<SubmitKind | null>(null);
  const savingRef = useRef(false);
  const err = (field: FieldKey): string | undefined => (errors[field] ? tm(errors[field]) : undefined);
  const jiraTaskError = jiraTaskErrorKey ? t(jiraTaskErrorKey) : err('jiraTaskKey');
  const clearError = (field: FieldKey) => {
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });
  };
  const validateFolder = (value: string): string | undefined => {
    if (value.trim().length === 0) return undefined;
    const parsed = parseConfluenceFolderUrl(value);
    return parsed.ok ? undefined : parsed.message;
  };
  const onFolderChange = (value: string) => {
    setFolderUrl(value);
    const message = validateFolder(value);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.form;
      if (message) next.confluenceFolderUrl = message;
      else delete next.confluenceFolderUrl;
      return next;
    });
  };
  const submit = (kind: SubmitKind) => {
    void runOnce(savingRef, async () => {
      setSaving(kind);
      try {
        await saveProject(kind);
      } finally {
        setSaving(null);
      }
    });
  };
  const saveProject = async (kind: SubmitKind) => {
    const pre: FieldErrors = {};
    if (!product) pre.productId = SCENARIO_MESSAGES.productUnknown;
    // Folder wajib diisi (Requirement 43.3). Pemeriksaan ini mencegah simpan saat link kosong.
    if (folderUrl.trim().length === 0) pre.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank;
    // Link epic wajib sebelum project dibuat (Requirement 92.4). Format dicek di sini, lalu tipe di Jira.
    const epicFormat = parseJiraEpicLink(epicLink);
    if (!epicFormat.ok) pre.jiraEpicLink = epicFormat.message;
    // Jira Task wajib (Requirement 49.2): kosong atau format salah berhenti tanpa request ke Jira.
    const taskFormatKey =
      jiraTaskInput.trim().length === 0
        ? 'sc.new.jiraTaskRequired'
        : parseJiraIssueKey(jiraTaskInput) === null
          ? 'defect.sit.invalid'
          : null;
    setJiraTaskErrorKey(taskFormatKey);
    if (Object.keys(pre).length > 0 || taskFormatKey !== null) {
      haptic.error();
      setErrors(pre);
      return;
    }
    const check = await checkJiraEpicLink(epicLink, {
      loadPat: () => jiraCredentials.load(pn),
      fetchFn: browserJiraFetch,
    });
    if (check.status === 'invalid') {
      haptic.error();
      setErrors({ jiraEpicLink: check.message });
      return;
    }
    // Jira Task diperiksa sesudah Epic dan sebelum createProject (Requirement 49.3 dan 49.4).
    setCheckingTask(true);
    const task = await checkJiraTask(jiraTaskInput, jiraTaskCheckDeps(pn)).finally(() => setCheckingTask(false));
    if (!task.ok) {
      haptic.error();
      setErrors({});
      setJiraTaskErrorKey(task.errorKey);
      return;
    }
    const result = createProject(
      {
        title,
        productId: activeId,
        mode: 'manual',
        frdText: '',
        trdText: '',
        confluenceFolderUrl: folderUrl,
        jiraEpicKey: check.key,
        jiraTaskKey: task.key,
        jiraTaskTitle: task.title,
      },
      kind === 'draft' ? 'draft' : 'create',
    );
    if (result.ok) {
      setErrors({});
      haptic.success();
      // Peringatan PAT atau Jira menggantikan notifikasi sukses, karena layar langsung berpindah.
      if (check.status === 'warning') {
        snackbar.show(check.message);
      } else {
        snackbar.show(t(kind === 'draft' ? 'sc.snack.draftSaved' : 'sc.snack.projectSaved'));
      }
      if (kind === 'draft') onSavedDraft?.();
      else onCreated(result.value.id);
      // Phase 11 (Requirement 1.1 sampai 1.4): tautkan ke halaman SC yang sudah ada. Berjalan di latar
      // setelah project tersimpan dan layar berpindah; kegagalan apa pun dilewati tanpa galat.
      if (session) {
        void linkExistingScForProject(result.value.id, session)
          .then((out) => {
            if (out.status === 'linked') snackbar.show(t('sc.snack.scLinkedExisting'));
          })
          .catch(() => undefined);
      }
    } else {
      haptic.error();
      setErrors(mapStoreErrors(result.errors));
    }
  };
  return (
    <Screen>
      <AppBar title={t('sc.new.title')} onBack={onCancel} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }} {...coachScroll}>
          <Card style={{ gap: 16 }}>
            <Field label={t('sc.lbl.product')} error={err('productId')}>
              <Input editable={false} value={product ? product.name : t('sc.new.noProduct')} />
            </Field>
            <Field label={t('sc.new.titleLabel')} error={err('title')}>
              <Input
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  clearError('title');
                }}
                placeholder={t('sc.new.titlePh')}
                invalid={!!errors.title}
              />
            </Field>
            <CoachTarget id="np.folder">
              <Field label={t('sc.new.folder')} error={err('confluenceFolderUrl')}>
                <Input
                  value={folderUrl}
                  onChangeText={onFolderChange}
                  placeholder={t('sc.new.folderPh')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  invalid={!!errors.confluenceFolderUrl}
                />
              </Field>
            </CoachTarget>
            <CoachTarget id="np.epic">
              <Field label={t('sc.new.epic')} error={err('jiraEpicLink')}>
                <Input
                  value={epicLink}
                  onChangeText={(v) => {
                    setEpicLink(v);
                    clearError('jiraEpicLink');
                  }}
                  placeholder={t('sc.new.epicPh')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  invalid={!!errors.jiraEpicLink}
                />
              </Field>
            </CoachTarget>
            <CoachTarget id="np.jiraTask">
              <JiraTaskField
                value={jiraTaskInput}
                onChangeText={(v) => {
                  setJiraTaskInput(v);
                  setJiraTaskErrorKey(null);
                  clearError('jiraTaskKey');
                }}
                error={jiraTaskError}
                editable={saving === null}
              />
            </CoachTarget>
            {errors.form ? <Notice text={tm(errors.form)} tone="danger" icon="alert-circle-outline" /> : null}
            {/* Tombol disusun satu kolom lebar penuh supaya label tidak terpotong pada layar kecil
                dan skala font besar (Requirement 51.2). */}
            <CoachTarget id="np.actions">
              <View style={{ gap: 10 }}>
                <Button
                  block
                  label={t('sc.draft.save')}
                  variant="secondary"
                  loading={saving === 'draft'}
                  loadingLabel={checkingTask ? t('sc.new.jiraTaskChecking') : t('common.saving')}
                  disabled={saving !== null}
                  onPress={() => submit('draft')}
                />
                <Button
                  block
                  label={t('common.save')}
                  loading={saving === 'continue'}
                  loadingLabel={checkingTask ? t('sc.new.jiraTaskChecking') : t('common.saving')}
                  disabled={saving !== null}
                  onPress={() => submit('continue')}
                />
                {onCancel ? <Button block label={t('common.cancel')} variant="secondary" onPress={onCancel} /> : null}
              </View>
            </CoachTarget>
          </Card>
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
export default NewProjectScreen;
