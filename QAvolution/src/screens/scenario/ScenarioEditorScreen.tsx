// src/screens/scenario/ScenarioEditorScreen.tsx
// Phase 4: editor test case untuk satu Project (mode manual maupun AI).
//
// - Mode AI: blok "Dokumen sumber" (FRD/TRD, read-only) dan aksi "Generate via AI"
//   yang dinonaktifkan (belum ada endpoint AI).
// - Daftar "Test case N" dengan ubah/hapus selama status Draft.
// - Form urutan: Jira key (opsional), Function, Nama test case (Scenario),
//   Data test, daftar Test step dinamis, Expected result.
// - "Tinjau" menuju layar review.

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

import HapusDialog from '../../components/HapusDialog';
import { colors } from '../../constants/theme';
import { canDeleteTestCase } from '../../store/deletion';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject } from '../../store/scenario';
import type { ScenarioTestCase } from '../../types/scenario';

export type ScenarioEditorScreenProps = {
  projectId: string;
  /** Menuju layar review ("Tinjau"). */
  onReview: () => void;
  /** Kembali (opsional), mis. ke Dashboard. */
  onBack?: () => void;
  /** True bila ScenarioFlow sedang berjalan pada project ini (Req 15.1, 15.2). */
  deleteLocked: boolean;
};

const DELETE_LOCKED_MESSAGE = 'Scenario sedang berjalan. Hapus tidak dapat dilakukan.';

type StepField = { key: string; text: string };

type FieldKey = 'jiraKey' | 'functionName' | 'name' | 'steps' | 'expectedResult' | 'form';
type FieldErrors = Partial<Record<FieldKey, string>>;

const AI_NOTE = 'Fitur AI perlu konfigurasi (endpoint belum tersedia)';
const FIELD_KEYS: FieldKey[] = ['jiraKey', 'functionName', 'name', 'steps', 'expectedResult', 'form'];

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
  const { state, addScenarioTestCase, updateScenarioTestCase, deleteScenarioTestCase } = useStore();

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo<ScenarioTestCase[]>(
    () => scenarioTestCasesForProject(state, projectId),
    [state, projectId],
  );

  const stepKeyRef = useRef(0);
  const newStep = (text = ''): StepField => {
    stepKeyRef.current += 1;
    return { key: `step-${stepKeyRef.current}`, text };
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [jiraKey, setJiraKey] = useState('');
  const [functionName, setFunctionName] = useState('');
  const [name, setName] = useState('');
  const [testData, setTestData] = useState('');
  const [steps, setSteps] = useState<StepField[]>(() => [newStep()]);
  const [expectedResult, setExpectedResult] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sourceOpen, setSourceOpen] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!project) {
    return (
      <View style={styles.flex}>
        <View style={styles.card}>
          <Text style={styles.emptyText}>Project tidak ditemukan</Text>
        </View>
        {onBack ? (
          <Pressable
            onPress={onBack}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryBtnText}>Kembali</Text>
          </Pressable>
        ) : null}
      </View>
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
      resetForm();
      setFormOpen(false);
    } else {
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
      setErrors(toFieldErrors(result.errors));
      return;
    }
    if (editingId === id) {
      resetForm();
      setFormOpen(false);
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
            <Text style={styles.heading}>{project.title}</Text>
            <Text style={styles.subheading}>
              {project.mode === 'ai' ? 'Mode AI' : 'Mode manual'} · {project.status} ·{' '}
              {testCases.length} test case
            </Text>
          </View>
          {onBack ? (
            <Pressable
              onPress={onBack}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryBtnText}>Kembali</Text>
            </Pressable>
          ) : null}
        </View>

        {project.mode === 'ai' ? (
          <View style={styles.card}>
            <Pressable
              onPress={() => setSourceOpen((v) => !v)}
              style={styles.rowTop}
              accessibilityRole="button"
              accessibilityState={{ expanded: sourceOpen }}
            >
              <Text style={styles.cardTitle}>Dokumen sumber</Text>
              <Text style={styles.mutedSmall}>{sourceOpen ? 'Sembunyikan' : 'Tampilkan'}</Text>
            </Pressable>
            {sourceOpen ? (
              <View>
                <Text style={styles.label}>FRD</Text>
                <Text style={styles.readonlyText}>{project.frdText}</Text>
                {project.trdText ? (
                  <View>
                    <Text style={styles.label}>TRD</Text>
                    <Text style={styles.readonlyText}>{project.trdText}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: true }}
              disabled
              style={[styles.primaryBtn, styles.disabledBtn, styles.generateBtn]}
            >
              <Text style={styles.disabledBtnText}>Generate via AI</Text>
            </Pressable>
            <Text style={styles.mutedSmall}>{AI_NOTE}</Text>
          </View>
        ) : null}

        {!isDraft ? (
          <View style={styles.infoBanner}>
            <Text style={styles.infoText}>
              Test case tidak dapat diubah setelah project disetujui.
            </Text>
          </View>
        ) : null}

        {errors.form && !formOpen ? <Text style={styles.error}>{errors.form}</Text> : null}

        {testCases.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.emptyText}>Belum ada test case</Text>
          </View>
        ) : (
          testCases.map((tc, index) => (
            <View key={tc.id} style={styles.card}>
              <View style={styles.rowTop}>
                <Text style={styles.tcId}>Test case {index + 1}</Text>
                {tc.jiraKey ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tc.jiraKey}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.tcTitle}>{tc.name}</Text>
              <Text style={styles.mutedSmall}>Function: {tc.functionName}</Text>
              {isDraft ? (
                <View style={styles.cardActions}>
                  <Pressable
                    onPress={() => openEdit(tc)}
                    style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ubah test case ${index + 1}`}
                  >
                    <Text style={styles.ghostBtnText}>Ubah</Text>
                  </Pressable>
                  {showDeleteButton ? (
                    <Pressable
                      onPress={() => requestDelete(tc.id)}
                      disabled={deleteLocked}
                      style={({ pressed }) => [
                        styles.dangerBtn,
                        deleteLocked && styles.disabledDangerBtn,
                        pressed && !deleteLocked && styles.pressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Hapus test case ${index + 1}`}
                      accessibilityState={{ disabled: deleteLocked }}
                    >
                      <Text style={[styles.dangerBtnText, deleteLocked && styles.disabledDangerText]}>
                        Hapus
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
              {isDraft && deleteLocked ? (
                <Text style={styles.mutedSmall}>{DELETE_LOCKED_MESSAGE}</Text>
              ) : null}
            </View>
          ))
        )}

        {isDraft && !formOpen ? (
          <Pressable
            onPress={openNew}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.primaryBtnText}>+ Tambah test case</Text>
          </Pressable>
        ) : null}

        {isDraft && formOpen ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {editingId ? 'Ubah test case' : `Test case ${testCases.length + 1}`}
            </Text>

            <Text style={styles.label}>Jira key (opsional)</Text>
            <TextInput
              value={jiraKey}
              onChangeText={(t) => {
                setJiraKey(t.toUpperCase());
                clearError('jiraKey');
              }}
              placeholder="Contoh: SQABRIMO26-7385"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={[styles.input, errors.jiraKey ? styles.inputError : null]}
            />
            {errors.jiraKey ? <Text style={styles.error}>{errors.jiraKey}</Text> : null}

            <Text style={styles.label}>Function</Text>
            <TextInput
              value={functionName}
              onChangeText={(t) => {
                setFunctionName(t);
                clearError('functionName');
              }}
              placeholder="Contoh: Login"
              placeholderTextColor={colors.muted}
              style={[styles.input, errors.functionName ? styles.inputError : null]}
            />
            {errors.functionName ? <Text style={styles.error}>{errors.functionName}</Text> : null}

            <Text style={styles.label}>Nama test case (Scenario)</Text>
            <TextInput
              value={name}
              onChangeText={(t) => {
                setName(t);
                clearError('name');
              }}
              placeholder="Contoh: Login dengan PIN benar"
              placeholderTextColor={colors.muted}
              style={[styles.input, errors.name ? styles.inputError : null]}
            />
            {errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

            <Text style={styles.label}>Data test</Text>
            <TextInput
              value={testData}
              onChangeText={setTestData}
              placeholder="Satu data per baris, mis. PN 123"
              placeholderTextColor={colors.muted}
              style={[styles.input, styles.multiline]}
              multiline
            />

            <Text style={styles.label}>Test step</Text>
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
                {steps.length > 1 ? (
                  <Pressable
                    onPress={() => removeStep(s.key)}
                    style={({ pressed }) => [styles.removeBtn, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Hapus langkah ${index + 1}`}
                  >
                    <Text style={styles.removeBtnText}>×</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            {errors.steps ? <Text style={styles.error}>{errors.steps}</Text> : null}
            <Pressable
              onPress={addStep}
              style={({ pressed }) => [styles.ghostBtn, styles.dashedBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.ghostBtnText}>+ Tambah langkah</Text>
            </Pressable>

            <Text style={styles.label}>Expected result</Text>
            <TextInput
              value={expectedResult}
              onChangeText={(t) => {
                setExpectedResult(t);
                clearError('expectedResult');
              }}
              placeholder="Contoh: Masuk ke beranda"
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
                <Text style={styles.primaryBtnText}>{editingId ? 'Simpan perubahan' : 'Simpan'}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <Pressable
          onPress={onReview}
          style={({ pressed }) => [styles.primaryBtn, styles.reviewBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryBtnText}>Tinjau</Text>
        </Pressable>
      </ScrollView>

      <HapusDialog
        visible={deleteTarget !== null}
        title={`Hapus test case ${deleteTargetIndex + 1}?`}
        message={`Test case "${deleteTarget?.name ?? ''}" akan dihapus dari project ini.`}
        busy={false}
        onConfirm={() => {
          if (deleteTarget) remove(deleteTarget.id);
        }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </KeyboardAvoidingView>
  );
}

export default ScenarioEditorScreen;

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
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 6 },
  mutedSmall: { color: colors.muted, fontSize: 12, marginTop: 4 },
  readonlyText: { color: colors.text, fontSize: 13, lineHeight: 19 },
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
    borderColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dashedBtn: { borderStyle: 'dashed', marginTop: 2 },
  ghostBtnText: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  dangerBtn: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.danger,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dangerBtnText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  disabledDangerBtn: { borderColor: colors.muted, opacity: 0.5 },
  disabledDangerText: { color: colors.muted },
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
  reviewBtn: { marginTop: 4 },
  generateBtn: { marginTop: 14 },
  disabledBtn: { backgroundColor: 'rgba(255,255,255,0.12)', opacity: 0.6 },
  disabledBtnText: { color: colors.muted, fontSize: 14, fontWeight: '700' },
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
  infoBanner: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accent2,
    backgroundColor: 'rgba(34,211,238,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoText: { color: colors.text, fontSize: 13 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center' },
  rowTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tcId: { color: colors.accent2, fontSize: 12, fontWeight: '700' },
  badge: {
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  tcTitle: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 6 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
});
