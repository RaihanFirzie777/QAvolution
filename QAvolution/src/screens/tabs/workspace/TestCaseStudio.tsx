// src/screens/tabs/workspace/TestCaseStudio.tsx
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
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { colors } from '../../../theme';
import { useStore } from '../../../store/StoreProvider';
import { requirementsForProduct, testCasesForProduct } from '../../../store/selectors';
import type { Requirement, TestCase } from '../../../store/types';

export type TestCaseStudioProps = {
  /** Product to show; defaults to the store's Active_Product. */
  productId?: string;
};

type StepField = { key: string; text: string };

type FieldErrors = Partial<Record<'requirementId' | 'title' | 'steps' | 'expectedResult' | 'form', string>>;

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TestCaseStudio({ productId }: TestCaseStudioProps) {
  const { state, createTestCase } = useStore();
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
      setErrors({ form: 'Pilih produk di Dashboard terlebih dahulu' });
      return;
    }
    const result = createTestCase(activeId, {
      requirementId,
      title,
      steps: steps.map((s) => s.text),
      expectedResult,
    });
    if (result.ok) {
      resetForm();
      setFormOpen(false);
      setLastCreatedId(result.value.id);
      setExpandedId(null);
    } else {
      setErrors(result.errors as FieldErrors);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.headerRow}>
          <View style={styles.flex}>
            <Text style={styles.heading}>Test Case Studio</Text>
            <Text style={styles.subheading}>
              {testCases.length} test case untuk produk ini
            </Text>
          </View>
          {!formOpen && (
            <Pressable
              onPress={openForm}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>+ Buat test case</Text>
            </Pressable>
          )}
        </View>

        {lastCreatedId && !formOpen && (
          <View style={styles.successBanner}>
            <Text style={styles.successText}>Test case {lastCreatedId} berhasil dibuat.</Text>
          </View>
        )}

        {formOpen && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Test case baru</Text>

            <Text style={styles.label}>Requirement terkait</Text>
            {requirements.length === 0 ? (
              <Text style={styles.muted}>Belum ada requirement untuk produk ini</Text>
            ) : (
              <View style={styles.chipWrap}>
                {requirements.map((r) => {
                  const selected = r.id === requirementId;
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => {
                        setRequirementId(r.id);
                        clearError('requirementId');
                      }}
                      style={[styles.chip, selected && styles.chipSelected]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.chipId, selected && styles.chipTextSelected]}>{r.id}</Text>
                      <Text
                        style={[styles.chipText, selected && styles.chipTextSelected]}
                        numberOfLines={1}
                      >
                        {r.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {errors.requirementId ? <Text style={styles.error}>{errors.requirementId}</Text> : null}

            <Text style={styles.label}>Judul</Text>
            <TextInput
              value={title}
              onChangeText={(t) => {
                setTitle(t);
                clearError('title');
              }}
              placeholder="Contoh: Login dengan PIN valid"
              placeholderTextColor={colors.muted}
              style={[styles.input, errors.title ? styles.inputError : null]}
            />
            {errors.title ? <Text style={styles.error}>{errors.title}</Text> : null}

            <Text style={styles.label}>Langkah-langkah</Text>
            {steps.map((s, index) => (
              <View key={s.key} style={styles.stepRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>{index + 1}</Text>
                </View>
                <TextInput
                  value={s.text}
                  onChangeText={(t) => updateStep(s.key, t)}
                  placeholder={`Langkah ${index + 1}`}
                  placeholderTextColor={colors.muted}
                  style={[styles.input, styles.stepInput, errors.steps ? styles.inputError : null]}
                  multiline
                />
                {steps.length > 1 && (
                  <Pressable
                    onPress={() => removeStep(s.key)}
                    style={({ pressed }) => [styles.removeBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus langkah ${index + 1}`}
                  >
                    <Text style={styles.removeBtnText}>×</Text>
                  </Pressable>
                )}
              </View>
            ))}
            {errors.steps ? <Text style={styles.error}>{errors.steps}</Text> : null}
            <Pressable
              onPress={addStep}
              style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.ghostBtnText}>+ Tambah langkah</Text>
            </Pressable>

            <Text style={styles.label}>Hasil yang diharapkan</Text>
            <TextInput
              value={expectedResult}
              onChangeText={(t) => {
                setExpectedResult(t);
                clearError('expectedResult');
              }}
              placeholder="Contoh: Pengguna masuk ke halaman beranda"
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.multiline, errors.expectedResult ? styles.inputError : null]}
              multiline
            />
            {errors.expectedResult ? <Text style={styles.error}>{errors.expectedResult}</Text> : null}

            {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}

            <View style={styles.formActions}>
              <Pressable
                onPress={cancelForm}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={submit}
                style={({ pressed }) => [styles.primaryBtn, styles.flex, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>Simpan</Text>
              </Pressable>
            </View>
          </View>
        )}

        {testCases.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyText}>Belum ada test case</Text>
          </View>
        ) : (
          testCases.map((tc) => {
            const expanded = expandedId === tc.id;
            const isNew = tc.id === lastCreatedId;
            return (
              <Pressable
                key={tc.id}
                onPress={() => setExpandedId(expanded ? null : tc.id)}
                style={({ pressed }) => [styles.card, isNew && styles.cardNew, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
              >
                <View style={styles.rowTop}>
                  <Text style={styles.tcId}>{tc.id}</Text>
                  <View style={styles.reqBadge}>
                    <Text style={styles.reqBadgeText}>{tc.requirementId}</Text>
                  </View>
                </View>
                <Text style={styles.tcTitle}>{tc.title}</Text>
                <Text style={styles.mutedSmall}>
                  {tc.steps.length} langkah · {formatTimestamp(tc.createdAt)}
                </Text>
                {expanded && (
                  <View style={styles.details}>
                    <Text style={styles.detailLabel}>Langkah-langkah</Text>
                    {tc.steps.map((step, i) => (
                      <Text key={`${tc.id}-s${i}`} style={styles.detailText}>
                        {i + 1}. {step}
                      </Text>
                    ))}
                    <Text style={[styles.detailLabel, styles.detailSpacing]}>Hasil yang diharapkan</Text>
                    <Text style={styles.detailText}>{tc.expectedResult}</Text>
                  </View>
                )}
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default TestCaseStudio;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32, gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '700' },
  subheading: { color: colors.muted, fontSize: 13, marginTop: 2 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  cardNew: { borderColor: colors.accent },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 6 },
  muted: { color: colors.muted, fontSize: 13 },
  mutedSmall: { color: colors.muted, fontSize: 12, marginTop: 4 },
  input: {
    backgroundColor: colors.inputBg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  inputError: { borderColor: colors.danger },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  error: { color: colors.danger, fontSize: 12, marginTop: 6 },
  chipWrap: { gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: 'rgba(56,189,248,0.22)' },
  chipId: { color: colors.accent2, fontSize: 12, fontWeight: '700' },
  chipText: { color: colors.text, fontSize: 13, flex: 1 },
  chipTextSelected: { color: colors.text },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  stepBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(56,189,248,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  stepInput: { flex: 1 },
  removeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,107,107,0.18)',
  },
  removeBtnText: { color: colors.danger, fontSize: 18, fontWeight: '700', lineHeight: 20 },
  ghostBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 2,
  },
  ghostBtnText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  formActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  primaryBtn: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: colors.bg1, fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.75 },
  successBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accent2,
    backgroundColor: 'rgba(34,211,238,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  successText: { color: colors.text, fontSize: 13 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tcId: { color: colors.accent2, fontSize: 12, fontWeight: '700' },
  reqBadge: {
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  reqBadgeText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  tcTitle: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 6 },
  details: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.cardBorder,
  },
  detailLabel: { color: colors.muted, fontSize: 12, fontWeight: '600', marginBottom: 4 },
  detailSpacing: { marginTop: 10 },
  detailText: { color: colors.text, fontSize: 13, lineHeight: 19 },
});
