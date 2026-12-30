// src/screens/SqaGenerateScreen.tsx
// Phase 11 Part 4 task 36.3 (Requirement 27.1, 27.5, 27.6, 28.1 sampai 28.4): layar SQA Generate.
// Dibuka dari FAB Workspace sebagai sub-layar Workspace (lihat WorkspaceScreen, state sqaOpen). Alur: link SC_Page
// (tombol Tempel) + Project_Key_SQA (saran dari produk dan tahun, dapat diubah) + produk -> Generate -> progres per
// langkah (SQA_STEPS) -> ringkasan hasil dengan "Buat project di Workspace" atau "Selesai (Jira saja)".
// Gagal di satu langkah menampilkan key yang sudah dibuat dan "Coba lagi" (resumeOf) yang melanjutkan tanpa
// Epic, Test Set, atau Test ganda. Keputusan tampilan murni ada di utils/sqaScreenState.
//
// Back saat berjalan: diblokir. Back sistem dan tombol back AppBar hanya menampilkan snackbar. Menutup layar di
// tengah jalan membuat key yang sudah dibuat tidak tercatat di layar, sehingga "Coba lagi" tidak mungkin dan
// Generate berikutnya bisa membuat Epic ganda. Proses ini singkat (beberapa request), jadi menunggu lebih aman
// daripada menawarkan "tutup tetap".

import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getStringAsync } from 'expo-clipboard';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import { useSnackbar } from '../components/SnackbarProvider';
import { AppBar, Button, Card, Chip, Content, Field, Input, Notice, Screen, SectionLabel, TextButton, Txt } from '../components/ui';
import { COACH_SCREEN_STEPS } from '../constants/coachSteps';
import { PRODUCT_APPS } from '../constants/config';
import { useScreenTour } from '../hooks/useScreenTour';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import { resumeOf, SQA_STEPS } from '../services/sqaGenerate';
import type { SqaGenerateFail, SqaGenerateOk, SqaResume } from '../services/sqaGenerate';
import { useStore } from '../store/StoreProvider';
import { useTheme } from '../theme/ThemeProvider';
import type { Session } from '../types/session';
import { screenScope } from '../utils/coachmark';
import { haptic } from '../utils/haptics';
import { setOperationBusy } from '../utils/operationBusy';
import { initialImportProductId } from '../utils/scenarioImport';
import {
  SQA_STEP_LABEL_KEYS,
  SQA_STEP_STATUS_KEYS,
  applyStepEvent,
  canGenerate,
  createdKeysView,
  failureView,
  formState,
  hasCreatedKeys,
  initialKeyField,
  initialStepStatuses,
  isPreRunFailure,
  keyFieldAfterEdit,
  keyFieldAfterProduct,
  projectFailKey,
  sqaBrowseUrl,
  sqaProjectInput,
  stepStatusesOf,
  type SqaKeyField,
  type SqaPhase,
  type SqaStepStatus,
  type SqaStepStatuses,
} from '../utils/sqaScreenState';

export type SqaGenerateScreenProps = {
  /** Sesi login: PN untuk PAT Jira dan Confluence tersimpan. */
  session: Session;
  /** Menutup layar dan kembali ke Workspace. */
  onBack: () => void;
  /** Membuka project yang dibuat atau ditemukan. Tanpa ini, layar ditutup dan snackbar tampil. */
  onOpenProject?: (projectId: string) => void;
};

/** Nama penanda operationBusy selama Generate berjalan (menahan kedaluwarsa sesi). */
export const SQA_BUSY_NAME = 'sqaGenerate';

const STEP_ICON: Record<SqaStepStatus, React.ComponentProps<typeof Ionicons>['name']> = {
  pending: 'ellipse-outline',
  running: 'sync-outline',
  done: 'checkmark-circle',
  failed: 'close-circle',
};

/** Pemblokir back sistem selama berjalan. Dipasang ulang (key berganti) setiap kali back ditekan. */
function BackBlock({ onBlocked }: { onBlocked: () => void }) {
  useBackClosable(true, onBlocked);
  return null;
}

function tcLabel(n: number): string {
  return `TC${String(n).padStart(2, '0')}`;
}

export default function SqaGenerateScreen({ session, onBack, onOpenProject }: SqaGenerateScreenProps) {
  const { state, generateSqaFromScPage, createProjectFromSharedPage, registerSelfCollaborator } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();

  const [link, setLink] = useState('');
  const [productId, setProductId] = useState<string | null>(() =>
    initialImportProductId(state.activeProductId, PRODUCT_APPS),
  );
  const [keyField, setKeyField] = useState<SqaKeyField>(() => initialKeyField(productId, new Date()));
  const [phase, setPhase] = useState<SqaPhase>('form');
  const [steps, setSteps] = useState<SqaStepStatuses>(initialStepStatuses);
  const [testsCreated, setTestsCreated] = useState(0);
  const [lastFail, setLastFail] = useState<SqaGenerateFail | null>(null);
  const [result, setResult] = useState<SqaGenerateOk | null>(null);
  const [projectError, setProjectError] = useState<string | null>(null);
  const [blockTick, setBlockTick] = useState(0);

  const runningRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const running = phase === 'running';
  useEffect(() => {
    if (!running) return;
    setOperationBusy(SQA_BUSY_NAME, true);
    return () => setOperationBusy(SQA_BUSY_NAME, false);
  }, [running]);

  // Tur mini layar (Requirement 29.4): link SC_Page, Project_Key_SQA, dan tombol Generate. Hanya saat form tampil
  // (tidak saat proses berjalan atau hasil tampil). hostOverlays 1: layar dibuka dari Workspace lewat
  // useBackClosable(sqaOpen), jadi satu entri OverlayStack itu milik layar ini.
  const coachScroll = useCoachScroller(screenScope('sqaGenerate'));
  useScreenTour('sqaGenerate', COACH_SCREEN_STEPS.sqaGenerate, phase === 'form', 1);

  const form = formState(phase, lastFail);
  const fail = phase === 'failed' && lastFail !== null ? failureView(lastFail) : null;
  const linkError = fail?.field === 'link' ? t(fail.message) : null;
  const keyError = fail?.field === 'key' ? t(fail.message) : null;

  function blockedBack() {
    setBlockTick((n) => n + 1);
    snackbar.show(t('sqa.running.backBlocked'));
  }

  function handleBack() {
    if (runningRef.current) {
      snackbar.show(t('sqa.running.backBlocked'));
      return;
    }
    onBack();
  }

  /** Perubahan masukan membatalkan pesan galat lama (tanpa key yang sudah dibuat, form dikunci bila ada). */
  function resetToForm() {
    if (phase === 'failed') {
      setPhase('form');
      setLastFail(null);
      setSteps(initialStepStatuses());
    }
  }

  function changeLink(value: string) {
    if (form.inputsLocked) return;
    setLink(value);
    resetToForm();
  }

  function changeKey(value: string) {
    if (form.inputsLocked) return;
    setKeyField(keyFieldAfterEdit(value));
    resetToForm();
  }

  function changeProduct(id: string) {
    if (form.productLocked) return;
    setProductId(id);
    setProjectError(null);
    // Key yang sudah dipakai (hasil atau Coba lagi) tidak diganti saran baru.
    if (!form.inputsLocked) setKeyField((f) => keyFieldAfterProduct(f, id, new Date()));
  }

  async function handlePaste() {
    if (form.inputsLocked) return;
    let text = '';
    try {
      text = await getStringAsync();
    } catch {
      text = '';
    }
    if (!mountedRef.current) return;
    if (text.trim() === '') {
      snackbar.show(t('sqa.paste.empty'));
      return;
    }
    changeLink(text.trim());
  }

  async function run(resume: SqaResume | null) {
    if (runningRef.current) return;
    runningRef.current = true;
    setPhase('running');
    setSteps(initialStepStatuses());
    setTestsCreated(Object.keys(resume?.testKeys ?? {}).length);
    setResult(null);
    setProjectError(null);
    try {
      const out = await generateSqaFromScPage(
        {
          link,
          projectKey: keyField.value,
          resume,
          onStep: (step, status) => {
            if (mountedRef.current) setSteps((prev) => applyStepEvent(prev, step, status));
          },
          onTestCreated: () => {
            if (mountedRef.current) setTestsCreated((n) => n + 1);
          },
        },
        session,
      );
      if (!mountedRef.current) return;
      setSteps(stepStatusesOf(out));
      if (out.ok) {
        haptic.success();
        setLastFail(null);
        setResult(out);
        setTestsCreated(createdKeysView(out.keys).testCount);
        setPhase('done');
      } else {
        haptic.error();
        setLastFail(out);
        setTestsCreated(createdKeysView(out.keys).testCount);
        setPhase('failed');
      }
    } finally {
      runningRef.current = false;
    }
  }

  function generate() {
    if (!canGenerate({ link, key: keyField.value, running: runningRef.current })) return;
    void run(null);
  }

  /** "Coba lagi": lanjut dari key yang sudah dibuat (resumeOf), tanpa Epic, Test Set, atau Test ganda. */
  function retry() {
    if (lastFail === null) return;
    void run(resumeOf(lastFail));
  }

  function openJira(key: string) {
    Linking.openURL(sqaBrowseUrl(key)).catch(() => snackbar.show(t('sqa.result.openFailed')));
  }

  /** "Buat project di Workspace" (Requirement 28.2). Project dengan pageId sama dibuka, tidak digandakan. */
  function createProject() {
    if (result === null) return;
    if (productId === null) {
      haptic.error();
      setProjectError('sqa.project.product');
      return;
    }
    const created = createProjectFromSharedPage(sqaProjectInput(result, productId));
    if (!created.ok) {
      haptic.error();
      setProjectError(projectFailKey(created.reason));
      return;
    }
    // Seperti alur Restore: user tercatat sebagai collaborator halaman SC di latar belakang. Tanpa penanda pembuat
    // karena pembuat halaman belum tentu user ini. Kegagalan tidak menggagalkan pembuatan project.
    if (!created.existing) void registerSelfCollaborator(created.projectId, session).catch(() => undefined);
    haptic.success();
    snackbar.show(t(created.existing ? 'sqa.snack.existing' : 'sqa.snack.created'));
    if (onOpenProject) onOpenProject(created.projectId);
    else onBack();
  }

  /** "Selesai (Jira saja)" (Requirement 28.3): menutup layar tanpa membuat project. */
  function finishJiraOnly() {
    onBack();
  }

  const generateEnabled = canGenerate({ link, key: keyField.value, running }) && !form.inputsLocked;
  const failKeys = lastFail !== null && hasCreatedKeys(lastFail.keys) ? createdKeysView(lastFail.keys) : null;
  // Kegagalan sebelum berjalan (key/link tidak valid, PAT Jira kosong, busy) tidak menampilkan progres.
  const showProgress =
    running || phase === 'done' || (phase === 'failed' && lastFail !== null && !isPreRunFailure(lastFail.reason));
  const resultView = result !== null ? createdKeysView(result.keys) : null;

  return (
    <Screen>
      <AppBar title={t('sqa.title')} onBack={handleBack} backLabel={t('common.back')} />
      {running ? <BackBlock key={blockTick} onBlocked={blockedBack} /> : null}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }} {...coachScroll}>
          <Card style={{ gap: 12 }}>
            <Txt variant="sub">{t('sqa.intro')}</Txt>
            <CoachTarget id="sqa.link">
              <Field label={t('sqa.link.label')} error={linkError}>
                <Input
                  value={link}
                  onChangeText={changeLink}
                  placeholder={t('sqa.link.placeholder')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!form.inputsLocked}
                  invalid={linkError !== null}
                  accessibilityLabel={t('sqa.link.label')}
                />
              </Field>
            </CoachTarget>
            <Button
              label={t('sqa.paste')}
              icon="clipboard-outline"
              variant="secondary"
              disabled={form.inputsLocked}
              accessibilityLabel={t('sqa.paste.a11y')}
              onPress={() => void handlePaste()}
            />
            <Field label={t('sqa.product.label')}>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {PRODUCT_APPS.map((app) => (
                  <Chip
                    key={app.id}
                    label={app.name}
                    selected={productId === app.id}
                    disabled={form.productLocked}
                    onPress={() => changeProduct(app.id)}
                  />
                ))}
              </View>
            </Field>
            <CoachTarget id="sqa.key">
              <Field
                label={t('sqa.key.label')}
                error={keyError}
                hint={t(productId === null ? 'sqa.key.hintNoProduct' : 'sqa.key.hint')}
              >
                <Input
                  value={keyField.value}
                  onChangeText={changeKey}
                  placeholder={t('sqa.key.placeholder')}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  mono
                  editable={!form.inputsLocked}
                  invalid={keyError !== null}
                  accessibilityLabel={t('sqa.key.label')}
                />
              </Field>
            </CoachTarget>
            {form.showGenerate ? (
              <CoachTarget id="sqa.generate">
                <Button
                  label={t('sqa.generate')}
                  icon="flash-outline"
                  loading={running}
                  loadingLabel={t('sqa.generating')}
                  disabled={!generateEnabled}
                  onPress={generate}
                />
              </CoachTarget>
            ) : null}
          </Card>

          {fail !== null && fail.field === null ? (
            <Card style={{ gap: 10 }}>
              {fail.titleKey !== null ? (
                <Txt variant="title" color={c.danger}>
                  {t(fail.titleKey, { step: lastFail !== null ? t(SQA_STEP_LABEL_KEYS[lastFail.failedStep]) : '' })}
                </Txt>
              ) : null}
              <Notice tone="danger" icon="alert-circle-outline" text={fail.messageIsKey ? t(fail.message) : tm(fail.message)} />
              {fail.toProfile !== null ? <Txt variant="sub">{t('sqa.fail.toProfile')}</Txt> : null}
              {failKeys !== null ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">{t('sqa.fail.created')}</Txt>
                  {failKeys.epicKey !== null ? (
                    <Txt variant="sub">{`${t('sqa.result.epic')}: ${failKeys.epicKey}`}</Txt>
                  ) : null}
                  {failKeys.testSetKey !== null ? (
                    <Txt variant="sub">{`${t('sqa.result.testSet')}: ${failKeys.testSetKey}`}</Txt>
                  ) : null}
                  <Txt variant="sub">{`${t('sqa.result.tests')}: ${failKeys.testCount}`}</Txt>
                </View>
              ) : null}
              {form.showRetry ? (
                <>
                  <Txt variant="small">{t('sqa.retry.hint')}</Txt>
                  <Button label={t('sqa.retry')} icon="refresh-outline" onPress={retry} />
                </>
              ) : null}
            </Card>
          ) : null}

          {showProgress ? (
            <Card style={{ gap: 8 }}>
              <SectionLabel text={t('sqa.progress.title')} />
              {SQA_STEPS.map((step) => {
                const status = steps[step];
                const label = t(SQA_STEP_LABEL_KEYS[step]);
                const statusText = t(SQA_STEP_STATUS_KEYS[status]);
                const color =
                  status === 'done' ? c.ok : status === 'failed' ? c.danger : status === 'running' ? c.brand : c.ink3;
                return (
                  <View
                    key={step}
                    accessible
                    accessibilityLabel={t('sqa.step.a11y', { step: label, status: statusText })}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                  >
                    <Ionicons name={STEP_ICON[status]} size={20} color={color} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt variant="body" color={status === 'pending' ? c.ink3 : c.ink}>
                        {label}
                      </Txt>
                      {step === 'tests' && status !== 'pending' ? (
                        <Txt variant="small">{t('sqa.tests.created', { n: testsCreated })}</Txt>
                      ) : null}
                    </View>
                    <Txt variant="small" color={color}>
                      {statusText}
                    </Txt>
                  </View>
                );
              })}
            </Card>
          ) : null}

          {phase === 'done' && result !== null && resultView !== null ? (
            <Card style={{ gap: 12 }}>
              <Txt variant="title" color={c.ok}>
                {t('sqa.result.title')}
              </Txt>
              <Txt variant="sub">{result.page.epicTitle}</Txt>
              {(
                [
                  ['sqa.result.epic', resultView.epicKey],
                  ['sqa.result.testSet', resultView.testSetKey],
                ] as const
              ).map(([labelKey, key]) =>
                key !== null ? (
                  <View key={labelKey} style={{ gap: 2 }}>
                    <Txt variant="label">{t(labelKey)}</Txt>
                    <Txt variant="mono" selectable>
                      {key}
                    </Txt>
                    <TextButton icon="open-outline" label={t('sqa.result.openJira', { key })} onPress={() => openJira(key)} />
                  </View>
                ) : null,
              )}
              <View style={{ gap: 2 }}>
                <Txt variant="label">{t('sqa.result.tests')}</Txt>
                <Txt variant="mono">{String(resultView.testCount)}</Txt>
              </View>
              {result.missingMacros.length > 0 ? (
                <Notice
                  tone="warn"
                  icon="warning-outline"
                  text={t('sqa.result.missing', { list: result.missingMacros.map(tcLabel).join(', ') })}
                />
              ) : null}
              <Txt variant="sub">{t('sqa.result.choose')}</Txt>
              {projectError !== null ? <Notice tone="danger" icon="alert-circle-outline" text={t(projectError)} /> : null}
              <Button label={t('sqa.result.createProject')} icon="add-circle-outline" onPress={createProject} />
              <Button label={t('sqa.result.jiraOnly')} variant="secondary" icon="checkmark-outline" onPress={finishJiraOnly} />
            </Card>
          ) : null}
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
