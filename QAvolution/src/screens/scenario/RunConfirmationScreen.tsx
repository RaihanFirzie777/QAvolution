// src/screens/scenario/RunConfirmationScreen.tsx
// "Konfirmasi Hasil" (Req 7.2 to 7.7, 7.11 to 7.14, 12.6, 13.11, 13.12).
//
// Read-only summary of the run draft. "Ubah hasil" goes back to the run and
// persists nothing. "Hasil sesuai & kirim ke Confluence" first saves the run
// with confirmRun, then publishes it with publishRun in the same tap.

import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import ConfluenceBadge from '../../components/ConfluenceBadge';
import EvidenceThumb from '../../components/EvidenceThumb';
import { evidenceExists } from '../../services/evidenceFiles';
import ResultChip from '../../components/ResultChip';
import { colors } from '../../constants/theme';
import { useStore } from '../../store/StoreProvider';
import { countUnfinished, folderUrlPrefill, scenarioTestCasesForProject } from '../../store/scenario';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import type { Session } from '../../types/session';
import type { ConfluenceStatus } from '../../types/confluence';
import type { RunTestCaseResult } from '../../types/scenario';

/** Pesan bila publikasi gagal tanpa hasil dari orkestrator (Req 9). */
const UNEXPECTED_PUBLISH_MESSAGE = 'Tidak dapat terhubung ke Confluence. Periksa koneksi/VPN';

export type RunConfirmationScreenProps = {
  projectId: string;
  /** Draft hasil dari ScenarioFlow, kunci: id test case. Hanya dibaca di layar ini. */
  results: Record<string, RunTestCaseResult>;
  /** Waktu saat "Selesai" ditekan (Req 7.2). */
  finishedAt: Date;
  /** Sesi BRIAM tester; dipakai untuk publikasi. */
  session: Session;
  /** Nama tampilan tester dari fetchDisplayName; null bila tidak ada. */
  testerDisplayName: string | null;
  /** "Ubah hasil": kembali ke langkah run tanpa menyimpan apa pun (Req 7.5). */
  onBackToRun: () => void;
  /**
   * Opsional. Dipanggil saat tester menghapus evidence overlay. ScenarioFlow memperbarui draft,
   * sehingga penghapusan bertahan setelah "Ubah hasil". Tanpa prop ini penghapusan hanya lokal.
   */
  onRemoveEvidence?: (testCaseId: string, evidenceId: string) => void;
  /** Dipanggil setelah run tersimpan, sebelum publikasi selesai (opsional). */
  onConfirmed?: (runId: string) => void;
  /** "Tutup" setelah publikasi selesai, atau keluar bila project tidak ditemukan. */
  onClose: () => void;
};

type Phase = 'review' | 'sending' | 'done';

type Outcome = { status: ConfluenceStatus; message: string };

function firstError(errors: Record<string, string>): string {
  return Object.values(errors)[0] ?? 'Hasil tidak dapat disimpan';
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function RunConfirmationScreen({
  projectId,
  results,
  finishedAt,
  session,
  testerDisplayName,
  onBackToRun,
  onRemoveEvidence,
  onConfirmed,
  onClose,
}: RunConfirmationScreenProps) {
  const { state, confirmRun, publishRun } = useStore();
  const project = state.projects.find((p) => p.id === projectId);
  const testCases = scenarioTestCasesForProject(state, projectId);

  const [folderUrl, setFolderUrl] = useState<string>(() =>
    project ? folderUrlPrefill(state, project) : '',
  );
  const [phase, setPhase] = useState<Phase>('review');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // Blocks a second tap before the re-render disables the button.
  const submittingRef = useRef(false);
  // Overlay evidence the tester removed here before confirming (O-3, R10.3).
  // Hanya dipakai bila onRemoveEvidence tidak diberikan; selain itu draft di ScenarioFlow yang berubah.
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const removeOverlayEvidence = (testCaseId: string, evidenceId: string) => {
    if (onRemoveEvidence) onRemoveEvidence(testCaseId, evidenceId);
    else setRemovedIds((prev) => [...prev, evidenceId]);
  };

  // One entry per test case in order; a test case without a draft entry is "not run".
  const runResults: RunTestCaseResult[] = testCases.map((tc) => ({
    scenarioTestCaseId: tc.id,
    result: results[tc.id]?.result ?? null,
    evidence: (results[tc.id]?.evidence ?? []).filter((e) => !removedIds.includes(e.id)),
  }));
  const passed = runResults.filter((r) => r.result === 'Pass').length;
  const failed = runResults.filter((r) => r.result === 'Fail').length;
  const blocked = runResults.filter((r) => r.result === 'Blocked').length;
  const notRun = countUnfinished(runResults);
  const total = runResults.length;

  const trimmedFolder = folderUrl.trim();
  const parsed = trimmedFolder === '' ? null : parseConfluenceFolderUrl(trimmedFolder);
  const folderValid = parsed !== null && parsed.ok;
  const folderHint =
    trimmedFolder === ''
      ? FOLDER_URL_MESSAGES.blank
      : parsed !== null && !parsed.ok
        ? parsed.message
        : null;
  const canEditFolder = phase === 'review';
  const canSend = phase === 'review' && folderValid && project !== undefined;

  const handleSend = async () => {
    if (submittingRef.current || !canSend) return;
    submittingRef.current = true;
    setErrorMessage(null);
    setPhase('sending');

    const saved = confirmRun(
      projectId,
      runResults,
      finishedAt,
      { personalNumber: session.personalNumber, displayName: testerDisplayName },
      trimmedFolder,
    );
    if (!saved.ok) {
      // Nothing was persisted; the tester can correct the link or go back.
      submittingRef.current = false;
      setErrorMessage(firstError(saved.errors));
      setPhase('review');
      return;
    }

    onConfirmed?.(saved.value.id);
    try {
      const sent = await publishRun(saved.value.id, session);
      setOutcome({ status: sent.confluence.status, message: sent.message });
    } catch {
      setOutcome({ status: 'failed', message: UNEXPECTED_PUBLISH_MESSAGE });
    }
    setPhase('done');
  };

  if (!project) {
    return (
      <View style={styles.container}>
        <Text style={styles.heading}>Konfirmasi Hasil</Text>
        <Text style={styles.error}>Project tidak ditemukan</Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={[styles.secondaryBtn, styles.mt]}>
          <Text style={styles.secondaryText}>Tutup</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.heading}>Konfirmasi Hasil</Text>
      <Text style={styles.subheading}>{project.title}</Text>

      {/* Read-only test case cards */}
      {runResults.map((r, index) => {
        const tc = testCases[index];
        const evidenceCount = r.evidence.length;
        const overlayEvidence = r.evidence.filter((e) => e.source === 'overlay');
        const dataLines = tc.testData.split(/\r?\n/).filter((line) => line.trim() !== '');
        return (
          <View key={tc.id} style={styles.card}>
            <Text style={styles.cardTitle}>Test case {index + 1}</Text>

            <Text style={styles.label}>Function</Text>
            <Text style={styles.value}>{tc.functionName}</Text>

            <Text style={styles.label}>Scenario</Text>
            <Text style={styles.value}>{tc.name}</Text>

            <Text style={styles.label}>Data test</Text>
            {dataLines.length === 0 ? (
              <Text style={styles.value}>-</Text>
            ) : (
              dataLines.map((line, i) => (
                <Text key={i} style={styles.value}>
                  {line}
                </Text>
              ))
            )}

            <Text style={styles.label}>Test step</Text>
            {tc.steps.map((step, i) => (
              <Text key={i} style={styles.value}>
                {i + 1}. {step}
              </Text>
            ))}

            <Text style={styles.label}>Expected result</Text>
            <Text style={styles.value}>{tc.expectedResult}</Text>

            <View style={styles.statusRow}>
              <ResultChip result={r.result} readOnly />
              <Text style={styles.evidenceText}>Evidence: {evidenceCount}</Text>
            </View>

            {overlayEvidence.length > 0 && (
              <>
                <Text style={styles.label}>Evidence dari overlay: {overlayEvidence.length}</Text>
                <View style={styles.thumbRow}>
                  {overlayEvidence.map((item) => (
                    <EvidenceThumb
                      key={item.id}
                      item={item}
                      exists={evidenceExists}
                      onRemove={
                        phase === 'review' ? () => removeOverlayEvidence(tc.id, item.id) : undefined
                      }
                    />
                  ))}
                </View>
              </>
            )}
          </View>
        );
      })}

      {/* Totals */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ringkasan</Text>
        <View style={styles.statsRow}>
          <Stat label="Passed" value={passed} />
          <Stat label="Failed" value={failed} />
          <Stat label="Blocked" value={blocked} />
          <Stat label="Not run" value={notRun} />
          <Stat label="Total" value={total} />
        </View>
      </View>

      {/* Required folder link (Req 7.11, 7.12, 13.11, 13.12) */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Link folder Confluence</Text>
        <TextInput
          value={folderUrl}
          onChangeText={setFolderUrl}
          editable={canEditFolder}
          placeholder="Tempel link folder (parent page) Confluence"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          accessibilityLabel="Link folder Confluence"
          style={[styles.input, folderHint !== null && trimmedFolder !== '' && styles.inputError]}
        />
        {folderHint !== null && <Text style={styles.error}>{folderHint}</Text>}
      </View>

      {errorMessage !== null && (
        <View style={styles.card}>
          <Text style={styles.error}>{errorMessage}</Text>
        </View>
      )}

      {/* Actions */}
      {phase === 'review' && (
        <View style={styles.actions}>
          <Pressable
            onPress={onBackToRun}
            accessibilityRole="button"
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.secondaryText}>Ubah hasil</Text>
          </Pressable>
          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSend }}
            style={({ pressed }) => [styles.primaryBtn, !canSend && styles.disabled, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>Hasil sesuai & kirim ke Confluence</Text>
          </Pressable>
        </View>
      )}

      {phase === 'sending' && (
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <ActivityIndicator color={colors.accent2} />
            <Text style={styles.value}>Mengirim ke Confluence...</Text>
          </View>
        </View>
      )}

      {phase === 'done' && outcome !== null && (
        <View style={styles.card}>
          <ConfluenceBadge status={outcome.status} />
          <Text style={[styles.value, styles.mt]}>{outcome.message}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryBtn, styles.mt, pressed && styles.pressed]}
          >
            <Text style={styles.primaryText}>Tutup</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 16, gap: 12 },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '700' },
  subheading: { color: colors.muted, fontSize: 13, marginTop: -6 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
    padding: 16,
  },
  cardTitle: { color: colors.accent2, fontSize: 15, fontWeight: '800', marginBottom: 4 },
  label: { color: colors.muted, fontSize: 12, marginTop: 10, marginBottom: 2 },
  value: { color: colors.text, fontSize: 14, lineHeight: 20 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  thumbRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  evidenceText: { color: colors.muted, fontSize: 13 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  stat: {
    flexGrow: 1,
    minWidth: 80,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginTop: 8,
  },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger, fontSize: 13, marginTop: 8 },
  actions: { gap: 10 },
  primaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryText: { color: colors.bg1, fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.75 },
  mt: { marginTop: 12 },
});
