// src/screens/workspace/TestCaseStudio.tsx
// Workspace module "2. Test Case Studio" (Req 7).
//
// - Lists every Test_Case of the Active_Product with id, title and linked
//   Requirement id, or "Belum ada test case" when there are none (Req 7.1, 7.9).
// - The create form offers only the Active_Product's Requirements, a title,
//   step fields that can be added/removed, and an expected result (Req 7.2, 7.3).
// - Submitting calls the store's createTestCase. On a validation failure the
//   form stays open and shows the per-field Indonesian messages; on success the
//   form closes and the new Test_Case appears at the top of the list
//   (Req 7.4, 7.5, 7.6).

import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Content,
  Divider,
  EmptyState,
  ErrorText,
  Field,
  IconButton,
  Input,
  Notice,
  Step,
  Tag,
  Txt,
} from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { useStore } from '../../store/StoreProvider';
import { requirementsForProduct, testCasesForProduct } from '../../store/selectors';
import type { Requirement, TestCase } from '../../types/workspace';
import { haptic } from '../../utils/haptics';

export type TestCaseStudioProps = {
  /** Product to show; defaults to the store's Active_Product. */
  productId?: string;
};

type StepField = { key: string; text: string };

type FieldErrors = Partial<Record<'requirementId' | 'title' | 'steps' | 'expectedResult' | 'form', string>>;

function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TestCaseStudio({ productId }: TestCaseStudioProps) {
  const { state, createTestCase } = useStore();
  const { t, tm, locale } = useI18n();
  const { c } = useTheme();
  const activeId = productId ?? state.activeProductId;

  const requirements = useMemo<Requirement[]>(
    () => (activeId ? requirementsForProduct(state, activeId) : []),
    [state, activeId],
  );
  const testCases = useMemo<TestCase[]>(
    () => (activeId ? testCasesForProduct(state, activeId) : []),
    [state, activeId],
  );

  const stepKeyRef = useRef(0);
  const newStep = (text = ''): StepField => {
    stepKeyRef.current += 1;
    return { key: `step-${stepKeyRef.current}`, text };
  };

  const [formOpen, setFormOpen] = useState(false);
  const [requirementId, setRequirementId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [steps, setSteps] = useState<StepField[]>(() => [newStep()]);
  const [expectedResult, setExpectedResult] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  const resetForm = () => {
    setRequirementId('');
    setTitle('');
    setSteps([newStep()]);
    setExpectedResult('');
    setErrors({});
  };

  const openForm = () => {
    resetForm();
    setLastCreatedId(null);
    setFormOpen(true);
  };

  const cancelForm = () => {
    resetForm();
    setFormOpen(false);
  };

  const clearError = (field: keyof FieldErrors) => {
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
    if (!activeId) {
      haptic.error();
      setErrors({ form: t('tcs.err.noProduct') });
      return;
    }
    const result = createTestCase(activeId, {
      requirementId,
      title,
      steps: steps.map((s) => s.text),
      expectedResult,
    });
    if (result.ok) {
      haptic.success();
      resetForm();
      setFormOpen(false);
      setLastCreatedId(result.value.id);
      setExpandedId(null);
    } else {
      haptic.error();
      setErrors(result.errors as FieldErrors);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <Content gap={12}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <Txt variant="sub" style={{ flex: 1 }}>
            {t('tcs.count', { n: testCases.length })}
          </Txt>
          {!formOpen && <Button label={t('tcs.create')} icon="add" size="sm" onPress={openForm} />}
        </View>

        {lastCreatedId && !formOpen && <Notice text={t('tcs.created', { id: lastCreatedId })} tone="ok" icon="checkmark-circle-outline" />}

        {formOpen && (
          <Card style={{ gap: 16 }}>
            <Txt variant="title">{t('tcs.newTitle')}</Txt>

            <Field label={t('tcs.reqLabel')} error={errors.requirementId ? tm(errors.requirementId) : null}>
              {requirements.length === 0 ? (
                <Txt variant="sub">{t('tcs.noReq')}</Txt>
              ) : (
                <View style={{ gap: 8 }}>
                  {requirements.map((r) => (
                    <Chip
                      key={r.id}
                      label={`${r.id} · ${r.title}`}
                      selected={r.id === requirementId}
                      onPress={() => {
                        setRequirementId(r.id);
                        clearError('requirementId');
                      }}
                    />
                  ))}
                </View>
              )}
            </Field>

            <Field label={t('tcs.titleLabel')} error={errors.title ? tm(errors.title) : null}>
              <Input
                value={title}
                onChangeText={(v) => {
                  setTitle(v);
                  clearError('title');
                }}
                placeholder={t('tcs.titlePh')}
                invalid={!!errors.title}
              />
            </Field>

            <Field label={t('tcs.stepsLabel')} error={errors.steps ? tm(errors.steps) : null}>
              <View style={{ gap: 8 }}>
                {steps.map((s, index) => (
                  <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Step n={index + 1} />
                    <Input
                      style={{ flex: 1 }}
                      value={s.text}
                      onChangeText={(v) => updateStep(s.key, v)}
                      placeholder={t('tcs.stepPh', { n: index + 1 })}
                      invalid={!!errors.steps}
                      multiline
                      multilineMinHeight={48}
                    />
                    {steps.length > 1 && (
                      <IconButton icon="close" label={t('tcs.removeStep', { n: index + 1 })} onPress={() => removeStep(s.key)} />
                    )}
                  </View>
                ))}
                <View style={{ alignItems: 'flex-start' }}>
                  <Button label={t('tcs.addStep')} icon="add" variant="secondary" size="sm" onPress={addStep} />
                </View>
              </View>
            </Field>

            <Field label={t('tcs.expectedLabel')} error={errors.expectedResult ? tm(errors.expectedResult) : null}>
              <Input
                value={expectedResult}
                onChangeText={(v) => {
                  setExpectedResult(v);
                  clearError('expectedResult');
                }}
                placeholder={t('tcs.expectedPh')}
                invalid={!!errors.expectedResult}
                multiline
              />
            </Field>

            {errors.form ? <ErrorText text={tm(errors.form)} /> : null}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label={t('common.cancel')} variant="secondary" onPress={cancelForm} />
              <Button label={t('common.save')} onPress={submit} style={{ flex: 1 }} />
            </View>
          </Card>
        )}

        {testCases.length === 0 ? (
          <EmptyState body={t('tcs.empty')} />
        ) : (
          testCases.map((tc) => {
            const expanded = expandedId === tc.id;
            const isNew = tc.id === lastCreatedId;
            return (
              <Card key={tc.id} selected={isNew} style={{ padding: 0 }}>
                <Pressable
                  onPress={() => setExpandedId(expanded ? null : tc.id)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  style={({ pressed }) => [{ padding: 14, gap: 6, borderRadius: 10 }, pressed && { backgroundColor: c.surface2 }]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Txt variant="id">{tc.id}</Txt>
                    <Tag label={tc.requirementId} mono />
                  </View>
                  <Txt variant="rowTitle">{tc.title}</Txt>
                  <Txt variant="meta">
                    {t('tcs.stepsCount', { n: tc.steps.length })} · {formatTimestamp(tc.createdAt, locale)}
                  </Txt>
                  {expanded && (
                    <View style={{ gap: 6, marginTop: 6 }}>
                      <Divider />
                      <Txt variant="label">{t('tcs.stepsLabel')}</Txt>
                      {tc.steps.map((step, i) => (
                        <Txt key={`${tc.id}-s${i}`} variant="body">
                          {i + 1}. {step}
                        </Txt>
                      ))}
                      <Txt variant="label" style={{ marginTop: 6 }}>
                        {t('tcs.expectedLabel')}
                      </Txt>
                      <Txt variant="body">{tc.expectedResult}</Txt>
                    </View>
                  )}
                </Pressable>
              </Card>
            );
          })
        )}
      </Content>
    </KeyboardAvoidingView>
  );
}

export default TestCaseStudio;
