// src/screens/scenario/ScenarioEditorScreen.tsx
// Phase 4: editor test case untuk satu Project (mode manual maupun AI).
//
// - Mode AI: blok "Dokumen sumber" (FRD/TRD, read-only) dan aksi "Generate via AI"
//   yang dinonaktifkan (belum ada endpoint AI).
// - Daftar "Test case N" dengan ubah/hapus selama status Draft.
// - Form urutan: Function, Nama test case (Scenario), Data test, daftar Test step dinamis,
//   Expected result. Tidak ada field link Jira; nilai `jiraKey` lama dibawa dari TC saat Ubah
//   dan diteruskan saat simpan supaya tidak hilang (Requirement 51.3, 51.4).
// - Phase 13 Draft Redesign (Requirement 91 sampai 94): header berisi tag status, "<mode> • N Test Case", dan ⋮ yang
//   membuka Sheet_Opsi_Draft (Edit Nama & Info Draft, Delete Draft). Tombol "+ Add test case" bergaris putus-putus.
//   Tombol "Approve & Continue" menempel di bawah, membuka pop-up konfirmasi, lalu overlay loading selama approve
//   (logika di useApproveDraft). Layar Review dihapus.

import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BlockingOverlay from '../../components/BlockingOverlay';
import ChoiceDialog from '../../components/ChoiceDialog';
import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import HapusDialog from '../../components/HapusDialog';
import ApproveDraftDialog from '../../components/scenario/ApproveDraftDialog';
import DraftInfoDialog from '../../components/scenario/DraftInfoDialog';
import DraftOptionsSheet from '../../components/scenario/DraftOptionsSheet';
import ScenarioTcDropdown, { ScenarioTcFields } from '../../components/ScenarioTcDropdown';
import { useSnackbar } from '../../components/SnackbarProvider';
import {
  AppBar,
  Button,
  Card,
  Content,
  EmptyState,
  Field,
  IconButton,
  Input,
  Notice,
  Screen,
  Step,
  Tag,
  Txt,
} from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { AI_GENERATION_ENABLED, PRODUCT_APPS } from '../../constants/config';
import { useApproveDraft } from '../../hooks/useApproveDraft';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useI18n } from '../../i18n/I18nProvider';
import { useStore } from '../../store/StoreProvider';
import { canDeleteTestCase, runsOfProject } from '../../store/deletion';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';
import { jiraTestLabel } from '../../store/scenarioJira';
import { radius } from '../../theme/palette';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { ScenarioTestCase } from '../../types/scenario';
import type { Session } from '../../types/session';
import { toggleOpenId } from '../../utils/accordion';
import { screenScope } from '../../utils/coachmark';
import { haptic } from '../../utils/haptics';
import { formatDraftSubtitle, projectModeKey } from '../../utils/projectHeader';

export type ScenarioEditorScreenProps = {
  projectId: string;
  /** Sesi BRIAM tester: membuat halaman SC saat approve dan membaca PAT Jira di Form_Info_Draft. */
  session: Session;
  /**
   * Dipanggil setelah approve berhasil (Requirement 94.6). scCreated true bila halaman SC baru dibuat; scLinked true
   * bila memakai halaman SC yang sudah ada; openMessage berisi pesan bila aplikasi produk gagal dibuka.
   */
  onApproved: (openMessage: string | null, scCreated: boolean, scLinked?: boolean) => void;
  /** Kembali (opsional), mis. ke Dashboard. */
  onBack?: () => void;
  /** Opsional. true selama approve berjalan; ScenarioFlow mengabaikan back sistem. */
  onBusyChange?: (busy: boolean) => void;
  /** True bila ScenarioFlow sedang berjalan pada project ini (Req 15.1, 15.2). */
  deleteLocked: boolean;
};

const useStyles = makeStyles((c) => ({
  addBtn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: c.lineStrong,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
  },
  addPressed: { backgroundColor: c.surface2 },
  footer: {
    backgroundColor: c.surface,
    borderTopWidth: 1,
    borderTopColor: c.line,
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
}));

type StepField = { key: string; text: string };

type FieldKey = 'functionName' | 'name' | 'steps' | 'expectedResult' | 'form';
type FieldErrors = Partial<Record<FieldKey, string>>;

// jiraKey tidak lagi punya field di form (Requirement 51.3), jadi errornya jatuh ke pesan form.
const FIELD_KEYS: FieldKey[] = ['functionName', 'name', 'steps', 'expectedResult', 'form'];

/** Memetakan errors dari store; kunci tak dikenal dijadikan pesan form. */
function toFieldErrors(errors: Record<string, string>): FieldErrors {
  const out: FieldErrors = {};
  for (const [k, v] of Object.entries(errors)) {
    if ((FIELD_KEYS as string[]).includes(k)) out[k as FieldKey] = v;
    else out.form = v;
  }
  return out;
}

export function ScenarioEditorScreen({
  projectId,
  session,
  onApproved,
  onBack,
  onBusyChange,
  deleteLocked,
}: ScenarioEditorScreenProps) {
  const { state, addScenarioTestCase, updateScenarioTestCase, deleteScenarioTestCase, deleteScenarioProject } =
    useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const snackbar = useSnackbar();
  // Phase 13 Draft Redesign: sheet ⋮, Form_Info_Draft, pop-up approve, dan proses approve. Dideklarasikan sebelum
  // return bersyarat (aturan hook).
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const approve = useApproveDraft({ projectId, session, onApproved, onBusyChange });

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo<ScenarioTestCase[]>(
    () => scenarioTestCasesForProject(state, projectId),
    [state, projectId],
  );
  // Tur mini saat editor pertama kali dibuka (Phase 11 Part 3 findings). Hook dipanggil sebelum return awal.
  const coachScroll = useCoachScroller(screenScope('editor'));
  useScreenTour('editor', COACH_SCREEN_STEPS.editor, project !== null);

  const stepKeyRef = useRef(0);
  const newStep = (text = ''): StepField => {
    stepKeyRef.current += 1;
    return { key: `step-${stepKeyRef.current}`, text };
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Tanpa field di form. Diisi dari tc.jiraKey saat Ubah dan dikosongkan untuk TC baru.
  const [jiraKey, setJiraKey] = useState('');
  const [functionName, setFunctionName] = useState('');
  const [name, setName] = useState('');
  const [testData, setTestData] = useState('');
  const [steps, setSteps] = useState<StepField[]>(() => [newStep()]);
  const [expectedResult, setExpectedResult] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sourceOpen, setSourceOpen] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Paling banyak satu TC terbuka (Requirement 53).
  const [openId, setOpenId] = useState<string | null>(null);
  const toggleOpen = (id: string) => setOpenId((prev) => toggleOpenId(prev, id));

  // Hapus project (hanya Draft), perilaku sama dengan Detail project (Req 110.4).
  const [projectDeleteOpen, setProjectDeleteOpen] = useState(false);
  const [projectDeleting, setProjectDeleting] = useState(false);
  const confirmProjectDelete = () => {
    if (projectDeleting || deleteLocked) return;
    setProjectDeleting(true);
    try {
      const res = deleteScenarioProject(projectId);
      setProjectDeleteOpen(false);
      if (res.ok) {
        haptic.success();
        snackbar.show(t('sc.snack.projectDeleted'));
        onBack?.();
      } else {
        haptic.error();
      }
    } finally {
      setProjectDeleting(false);
    }
  };

  const err = (field: FieldKey): string | undefined => (errors[field] ? tm(errors[field]) : undefined);

  if (!project) {
    return (
      <Screen>
        <AppBar title={t('sc.editor.notFound')} onBack={onBack} backLabel={t('common.back')} />
        <Content>
          <EmptyState body={t('sc.editor.notFound')} />
          {onBack ? <Button label={t('common.back')} variant="secondary" onPress={onBack} /> : null}
        </Content>
      </Screen>
    );
  }

  const isDraft = project.status === 'Draft';
  const showDeleteButton = canDeleteTestCase(project);
  const deleteTarget = testCases.find((tc) => tc.id === confirmDeleteId) ?? null;
  const deleteTargetIndex = deleteTarget ? testCases.indexOf(deleteTarget) : -1;

  const resetForm = () => {
    setEditingId(null);
    setJiraKey('');
    setFunctionName('');
    setName('');
    setTestData('');
    setSteps([newStep()]);
    setExpectedResult('');
    setErrors({});
  };

  const openNew = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (tc: ScenarioTestCase) => {
    setEditingId(tc.id);
    setJiraKey(tc.jiraKey ?? '');
    setFunctionName(tc.functionName);
    setName(tc.name);
    setTestData(tc.testData);
    setSteps(tc.steps.length > 0 ? tc.steps.map((s) => newStep(s)) : [newStep()]);
    setExpectedResult(tc.expectedResult);
    setErrors({});
    setOpenId(tc.id);
    setFormOpen(true);
  };

  const cancelForm = () => {
    resetForm();
    setFormOpen(false);
  };

  const clearError = (field: FieldKey) => {
    if (errors[field] || errors.form) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        delete next.form;
        return next;
      });
    }
  };

  const updateStep = (key: string, text: string) => {
    setSteps((prev) => prev.map((s) => (s.key === key ? { ...s, text } : s)));
    clearError('steps');
  };
  const addStep = () => setSteps((prev) => [...prev, newStep()]);
  const removeStep = (key: string) =>
    setSteps((prev) => (prev.length <= 1 ? prev : prev.filter((s) => s.key !== key)));

  const submit = () => {
    const input = {
      jiraKey,
      functionName,
      name,
      testData,
      steps: steps.map((s) => s.text),
      expectedResult,
    };
    const result = editingId
      ? updateScenarioTestCase(editingId, input)
      : addScenarioTestCase(projectId, input);
    if (result.ok) {
      haptic.success();
      snackbar.show(t(editingId ? 'sc.snack.testCaseUpdated' : 'sc.snack.testCaseAdded'));
      resetForm();
      setFormOpen(false);
    } else {
      haptic.error();
      setErrors(toFieldErrors(result.errors));
    }
  };

  const requestDelete = (id: string) => {
    if (deleteLocked || !canDeleteTestCase(project)) return;
    setConfirmDeleteId(id);
  };

  const remove = (id: string) => {
    const result = deleteScenarioTestCase(id);
    setConfirmDeleteId(null);
    if (!result.ok) {
      haptic.error();
      setErrors(toFieldErrors(result.errors));
      return;
    }
    haptic.success();
    snackbar.show(t('sc.snack.testCaseDeleted'));
    if (editingId === id) {
      resetForm();
      setFormOpen(false);
    }
  };

  // Form tunggal untuk tambah (di bawah daftar) dan ubah (di dalam dropdown TC).
  const renderForm = () => (
    <View style={{ gap: 16 }}>
      <Txt variant="title">{editingId ? t('sc.editor.editTitle') : t('sc.tcN', { n: testCases.length + 1 })}</Txt>

      <Field label={t('sc.lbl.function')} error={err('functionName')}>
        <Input
          value={functionName}
          onChangeText={(v) => {
            setFunctionName(v);
            clearError('functionName');
          }}
          placeholder={t('sc.editor.functionPh')}
          invalid={!!errors.functionName}
        />
      </Field>

      <Field label={t('sc.editor.name')} error={err('name')}>
        <Input
          value={name}
          onChangeText={(v) => {
            setName(v);
            clearError('name');
          }}
          placeholder={t('sc.editor.namePh')}
          invalid={!!errors.name}
        />
      </Field>

      <Field label={t('sc.lbl.testData')}>
        <Input
          value={testData}
          onChangeText={setTestData}
          placeholder={t('sc.editor.testDataPh')}
          multiline
          multilineMinHeight={72}
        />
      </Field>

      <Field label={t('sc.lbl.testStep')} error={err('steps')}>
        <View style={{ gap: 8 }}>
          {steps.map((s, index) => (
            <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Step n={index + 1} />
              <Input
                style={{ flex: 1 }}
                value={s.text}
                onChangeText={(v) => updateStep(s.key, v)}
                placeholder={t('sc.editor.stepPh', { n: index + 1 })}
                invalid={!!errors.steps}
                multiline
                multilineMinHeight={48}
              />
              {steps.length > 1 ? (
                <IconButton
                  icon="close"
                  label={t('sc.editor.removeStepA11y', { n: index + 1 })}
                  onPress={() => removeStep(s.key)}
                />
              ) : null}
            </View>
          ))}
          <Button label={t('sc.editor.addStep')} variant="secondary" size="sm" onPress={addStep} />
        </View>
      </Field>

      <Field label={t('sc.lbl.expected')} error={err('expectedResult')}>
        <Input
          value={expectedResult}
          onChangeText={(v) => {
            setExpectedResult(v);
            clearError('expectedResult');
          }}
          placeholder={t('sc.editor.expectedPh')}
          invalid={!!errors.expectedResult}
          multiline
          multilineMinHeight={72}
        />
      </Field>

      {errors.form ? <Notice text={tm(errors.form)} tone="danger" icon="alert-circle-outline" /> : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button label={t('common.cancel')} variant="secondary" onPress={cancelForm} />
        <Button
          label={editingId ? t('sc.editor.saveChanges') : t('common.save')}
          onPress={submit}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );

  // Requirement 94.1: Approve hanya untuk Draft yang siap (semua TC lengkap).
  const ready = validateReadyForApproval(state, projectId);
  const productName = PRODUCT_APPS.find((a) => a.id === project.productId)?.name ?? project.productId;
  const showFooter = isDraft && !formOpen;

  // Requirement 94.3: pop-up ditutup dulu, lalu overlay tampil selama approve berjalan.
  const startApprove = () => {
    setApproveOpen(false);
    void approve.run();
  };

  return (
    <Screen>
      <AppBar
        title={project.title.trim()}
        subtitle={formatDraftSubtitle(t(projectModeKey(project)), testCases.length)}
        badge={<Tag label={t(`hist.project.status.${project.status}`)} tone={isDraft ? 'warn' : 'neutral'} />}
        wrapTitle
        onBack={onBack}
        backLabel={t('common.back')}
        right={
          isDraft ? (
            <CoachTarget id="ed.more">
              <IconButton icon="ellipsis-vertical" label={t('sc.draft.more')} onPress={() => setOptionsOpen(true)} />
            </CoachTarget>
          ) : null
        }
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }} {...coachScroll}>
          {AI_GENERATION_ENABLED && project.mode === 'ai' ? (
            <Card>
              <Pressable
                onPress={() => setSourceOpen((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                accessibilityRole="button"
                accessibilityState={{ expanded: sourceOpen }}
              >
                <Txt variant="title">{t('sc.editor.source')}</Txt>
                <Txt variant="small">{sourceOpen ? t('sc.editor.hide') : t('sc.editor.show')}</Txt>
              </Pressable>
              {sourceOpen ? (
                <View style={{ gap: 8 }}>
                  <Txt variant="label">FRD</Txt>
                  <Txt variant="sub">{project.frdText}</Txt>
                  {project.trdText ? (
                    <>
                      <Txt variant="label">TRD</Txt>
                      <Txt variant="sub">{project.trdText}</Txt>
                    </>
                  ) : null}
                </View>
              ) : null}
              <Button label={t('sc.mode.ai')} variant="secondary" disabled />
              <Txt variant="small">{t('sc.aiNote')}</Txt>
            </Card>
          ) : null}

          {!isDraft ? <Notice text={t('sc.editor.locked')} tone="brand" icon="information-circle-outline" /> : null}

          {errors.form && !formOpen ? (
            <Notice text={tm(errors.form)} tone="danger" icon="alert-circle-outline" />
          ) : null}

          <CoachTarget id="ed.list" style={{ gap: 12 }}>
          {testCases.length === 0 ? (
            <EmptyState body={t('sc.editor.empty')} />
          ) : (
            testCases.map((tc, index) => (
              <ScenarioTcDropdown
                key={tc.id}
                order={tc.order}
                name={tc.name}
                expanded={openId === tc.id}
                onToggle={() => toggleOpen(tc.id)}
              >
                {tc.jiraKey ? (
                  <View style={{ flexDirection: 'row' }}>
                    <Tag label={tc.jiraKey} mono />
                  </View>
                ) : null}
                <ScenarioTcFields tc={tc} jiraTestKey={jiraTestLabel(project, tc.id)} />
                {isDraft && formOpen && editingId === tc.id ? renderForm() : null}
                {isDraft && !(formOpen && editingId === tc.id) ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <Button
                      label={t('common.edit')}
                      accessibilityLabel={t('sc.editor.editA11y', { n: index + 1 })}
                      variant="secondary"
                      size="sm"
                      onPress={() => openEdit(tc)}
                    />
                    {showDeleteButton ? (
                      <Button
                        label={t('common.delete')}
                        accessibilityLabel={t('sc.editor.deleteA11y', { n: index + 1 })}
                        variant="danger"
                        size="sm"
                        disabled={deleteLocked}
                        onPress={() => requestDelete(tc.id)}
                      />
                    ) : null}
                  </View>
                ) : null}
                {isDraft && deleteLocked ? <Txt variant="small">{t('sc.editor.deleteLocked')}</Txt> : null}
              </ScenarioTcDropdown>
            ))
          )}
          </CoachTarget>

          {/* Requirement 93.2: tombol tambah bergaris putus-putus; form tambah menggantikannya selama terbuka. */}
          {isDraft && !formOpen ? (
            <CoachTarget id="ed.add">
              <Pressable
                onPress={openNew}
                accessibilityRole="button"
                accessibilityLabel={t('sc.editor.add')}
                style={({ pressed }) => [s.addBtn, pressed ? s.addPressed : null]}
              >
                <Txt variant="rowTitle" color={c.brand}>
                  {t('sc.editor.add')}
                </Txt>
              </Pressable>
            </CoachTarget>
          ) : null}

          {isDraft && formOpen && !editingId ? <Card>{renderForm()}</Card> : null}
        </Content>

        {/* Requirement 94.1: tombol Approve menempel di bawah, tersembunyi selama form TC terbuka. */}
        {showFooter ? (
          <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>
            {!ready.ok ? <Notice text={tm(ready.message)} tone="warn" icon="alert-circle-outline" /> : null}
            {approve.error !== null ? <Notice text={approve.error} tone="danger" icon="alert-circle-outline" /> : null}
            <CoachTarget id="ed.approve">
              <Button
                block
                label={t('sc.editor.approve')}
                disabled={!ready.ok || approve.busy}
                onPress={() => {
                  approve.clearError();
                  setApproveOpen(true);
                }}
                style={{ minHeight: 52 }}
              />
            </CoachTarget>
          </View>
        ) : null}
      </KeyboardAvoidingView>

      <DraftOptionsSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        onEdit={() => setInfoOpen(true)}
        onDelete={() => setProjectDeleteOpen(true)}
        deleteLocked={deleteLocked}
      />

      <DraftInfoDialog
        visible={infoOpen}
        project={project}
        personalNumber={session.personalNumber}
        onClose={() => setInfoOpen(false)}
      />

      <ApproveDraftDialog
        visible={approveOpen}
        projectTitle={project.title}
        productName={productName}
        testCaseCount={testCases.length}
        onCancel={() => setApproveOpen(false)}
        onConfirm={startApprove}
      />

      {/* Requirement 94.4: selisih TC dengan halaman SC; pilihan menjalankan approve ulang dengan overlay. */}
      <ChoiceDialog
        visible={approve.review !== null}
        title={t('sc.review.diff.title')}
        message={t('sc.review.diff.message', {
          nameDiffers: approve.review?.nameDiffers.length ?? 0,
          localOnly: approve.review?.localOnly.length ?? 0,
          remoteOnly: approve.review?.remoteOnly.length ?? 0,
        })}
        options={[
          { label: t('sc.review.diff.followRemote'), onPress: () => approve.decide('followRemote') },
          { label: t('sc.review.diff.keepLocal'), onPress: () => approve.decide('keepLocal'), variant: 'secondary' },
        ]}
        cancelLabel={t('sc.review.diff.cancel')}
        onCancel={approve.dismissReview}
      />

      <BlockingOverlay visible={approve.busy} label={t('sc.approve.loadingA11y')} />

      <HapusDialog
        visible={deleteTarget !== null}
        title={t('sc.editor.deleteTitle', { n: deleteTargetIndex + 1 })}
        message={t('sc.editor.deleteMessage', { name: deleteTarget?.name ?? '' })}
        busy={false}
        onConfirm={() => {
          if (deleteTarget) remove(deleteTarget.id);
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
      <HapusDialog
        visible={projectDeleteOpen}
        title={t('ws.delete.title')}
        message={t('ws.delete.message', { title: project.title, n: runsOfProject(state, projectId).length })}
        busy={projectDeleting}
        onConfirm={confirmProjectDelete}
        onCancel={() => {
          if (!projectDeleting) setProjectDeleteOpen(false);
        }}
      />
    </Screen>
  );
}

export default ScenarioEditorScreen;
