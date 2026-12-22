// src/screens/scenario/ScenarioEditorScreen.tsx
// Phase 4: editor test case untuk satu Project (mode manual maupun AI).
//
// - Mode AI: blok "Dokumen sumber" (FRD/TRD, read-only) dan aksi "Generate via AI"
//   yang dinonaktifkan (belum ada endpoint AI).
// - Daftar "Test case N" dengan ubah/hapus selama status Draft.
// - Form urutan: Function, Nama test case (Scenario), Data test, daftar Test step dinamis,
//   Expected result. Tidak ada field link Jira; nilai `jiraKey` lama dibawa dari TC saat Ubah
//   dan diteruskan saat simpan supaya tidak hilang (Requirement 51.3, 51.4).
// - "Tinjau" menuju layar review.

import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import HapusDialog from '../../components/HapusDialog';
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
import { AI_GENERATION_ENABLED } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useI18n } from '../../i18n/I18nProvider';
import { useStore } from '../../store/StoreProvider';
import { canDeleteTestCase, runsOfProject } from '../../store/deletion';
import { scenarioTestCasesForProject } from '../../store/scenario';
import { jiraTestLabel } from '../../store/scenarioJira';
import type { ScenarioTestCase } from '../../types/scenario';
import { toggleOpenId } from '../../utils/accordion';
import { screenScope } from '../../utils/coachmark';
import { haptic } from '../../utils/haptics';
import { formatProjectHeaderLines, projectModeKey } from '../../utils/projectHeader';

export type ScenarioEditorScreenProps = {
  projectId: string;
  /** Menuju layar review ("Tinjau"). */
  onReview: () => void;
  /** Kembali (opsional), mis. ke Dashboard. */
  onBack?: () => void;
  /** True bila ScenarioFlow sedang berjalan pada project ini (Req 15.1, 15.2). */
  deleteLocked: boolean;
};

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
  onReview,
  onBack,
  deleteLocked,
}: ScenarioEditorScreenProps) {
  const { state, addScenarioTestCase, updateScenarioTestCase, deleteScenarioTestCase, deleteScenarioProject } =
    useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();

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

  const [headerTitle, headerSubtitle] = formatProjectHeaderLines(
    project.title,
    t(projectModeKey(project)),
    t(`hist.project.status.${project.status}`),
    testCases.length,
  );

  return (
    <Screen>
      <AppBar
        title={headerTitle}
        subtitle={headerSubtitle}
        wrapTitle
        onBack={onBack}
        backLabel={t('common.back')}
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

          {isDraft && !formOpen ? (
            <CoachTarget id="ed.add">
              <Button label={t('sc.editor.add')} onPress={openNew} />
            </CoachTarget>
          ) : null}

          {isDraft && formOpen && !editingId ? <Card>{renderForm()}</Card> : null}

          <CoachTarget id="ed.review">
            <Button label={t('sc.editor.review')} onPress={onReview} />
          </CoachTarget>
          {isDraft ? (
            <>
              {deleteLocked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}
              <Button
                variant="danger"
                label={t('hist.project.delete')}
                accessibilityLabel={t('hist.project.delete.a11y', { title: project.title })}
                disabled={deleteLocked}
                onPress={() => setProjectDeleteOpen(true)}
              />
            </>
          ) : null}
        </Content>
      </KeyboardAvoidingView>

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
