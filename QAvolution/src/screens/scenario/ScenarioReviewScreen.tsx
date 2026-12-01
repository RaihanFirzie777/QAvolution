// Phase 4: tinjauan read-only sebelum project disetujui (Req 4, 5).

import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PRODUCT_APPS } from '../../constants/config';
import { colors } from '../../constants/theme';
import { openProductApp } from '../../services/openApp';
import { useStore } from '../../store/StoreProvider';
import { scenarioTestCasesForProject, validateReadyForApproval } from '../../store/scenario';

export type ScenarioReviewScreenProps = {
  projectId: string;
  /** Kembali ke langkah edit (hanya ditampilkan saat status Draft). */
  onBackToEdit: () => void;
  /** Dipanggil setelah persetujuan; openMessage berisi pesan jika aplikasi gagal dibuka. */
  onApproved: (openMessage: string | null) => void;
};

export default function ScenarioReviewScreen({ projectId, onBackToEdit, onApproved }: ScenarioReviewScreenProps) {
  const { state, approveProject } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const project = state.projects.find((p) => p.id === projectId) ?? null;
  const testCases = useMemo(() => scenarioTestCasesForProject(state, projectId), [state, projectId]);
  const ready = useMemo(() => validateReadyForApproval(state, projectId), [state, projectId]);

  if (!project) {
    return (
      <View style={styles.container}>
        <Text style={styles.error}>Project tidak ditemukan</Text>
      </View>
    );
  }

  const app = PRODUCT_APPS.find((a) => a.id === project.productId) ?? null;
  const isDraft = project.status === 'Draft';
  const canContinue = (isDraft && ready.ok) || project.status === 'Approved';
  const disabledReason = isDraft && !ready.ok ? ready.message : null;

  const handleApprove = async () => {
    if (busy || !canContinue) return;
    setBusy(true);
    setError(null);
    try {
      if (isDraft) {
        const res = approveProject(project.id);
        if (!res.ok) {
          setError(Object.values(res.errors)[0] ?? 'Project tidak dapat disetujui');
          return;
        }
      }
      let message: string | null = null;
      if (app) {
        const opened = await openProductApp(app);
        if (!opened.ok) message = opened.message;
      }
      onApproved(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Tinjau Scenario</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Judul</Text>
        <Text style={styles.value}>{project.title}</Text>
        <Text style={styles.label}>Produk</Text>
        <Text style={styles.value}>{app ? app.name : project.productId}</Text>
        <Text style={styles.label}>Mode</Text>
        <Text style={styles.value}>{project.mode === 'ai' ? 'Generate via AI' : 'Buat manual'}</Text>
      </View>

      {testCases.length === 0 ? <Text style={styles.muted}>Belum ada test case.</Text> : null}

      {testCases.map((t) => (
        <View key={t.id} style={styles.card}>
          <Text style={styles.cardTitle}>Test case {t.order}</Text>
          {t.jiraKey ? <Text style={styles.value}>{t.jiraKey}</Text> : null}
          <Text style={styles.label}>Function</Text>
          <Text style={styles.value}>{t.functionName}</Text>
          <Text style={styles.label}>Scenario</Text>
          <Text style={styles.value}>{t.name}</Text>
          <Text style={styles.label}>Data test</Text>
          <Text style={styles.value}>{t.testData.trim() === '' ? '-' : t.testData}</Text>
          <Text style={styles.label}>Langkah</Text>
          {t.steps.map((s, i) => (
            <Text key={i} style={styles.value}>
              {i + 1}. {s}
            </Text>
          ))}
          <Text style={styles.label}>Expected result</Text>
          <Text style={styles.value}>{t.expectedResult}</Text>
        </View>
      ))}

      {disabledReason ? <Text style={styles.error}>{disabledReason}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Pressable
        onPress={handleApprove}
        disabled={!canContinue || busy}
        accessibilityRole="button"
        accessibilityState={{ disabled: !canContinue || busy }}
        style={[styles.primary, (!canContinue || busy) && styles.disabled]}
      >
        <Text style={styles.primaryText}>Setuju & lanjutkan automation</Text>
      </Pressable>

      {isDraft ? (
        <Pressable onPress={onBackToEdit} disabled={busy} accessibilityRole="button" style={styles.secondary}>
          <Text style={styles.secondaryText}>Kembali ke edit</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
  title: { color: colors.text, fontSize: 20, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  cardTitle: { color: colors.accent, fontSize: 16, fontWeight: '700', marginBottom: 4 },
  label: { color: colors.muted, fontSize: 12, marginTop: 6 },
  value: { color: colors.text, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, fontSize: 13 },
  primary: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryText: { color: colors.bg1, fontWeight: '700', fontSize: 15 },
  disabled: { opacity: 0.4 },
  secondary: {
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 15 },
});
