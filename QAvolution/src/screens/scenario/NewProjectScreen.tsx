// src/screens/scenario/NewProjectScreen.tsx
// Phase 4: form "Project Scenario Baru" (R1, R13).
//
// - Produk ditampilkan read-only dari produk aktif.
// - Pilihan cara: "Buat manual" (judul + produk saja) atau "Generate via AI"
//   (FRD wajib, TRD opsional, tombol "Generate" nonaktif).
// - Link folder Confluence opsional di kedua mode, divalidasi inline oleh parser.
// - "Simpan" memanggil createProject; error per field tampil di bawah input,
//   sukses memanggil onCreated(projectId) untuk lanjut ke langkah `editor`.

import React, { useMemo, useState } from 'react';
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

import { PRODUCT_APPS } from '../../constants/config';
import { colors } from '../../constants/theme';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { ProjectMode } from '../../types/scenario';
import { parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';

export type NewProjectScreenProps = {
  /** Produk yang dipakai; default produk aktif di store. */
  productId?: string;
  /** Dipanggil setelah project Draft tersimpan; flow lanjut ke `editor`. */
  onCreated: (projectId: string) => void;
  /** Opsional: menutup form tanpa menyimpan. */
  onCancel?: () => void;
};

type FieldKey = 'title' | 'mode' | 'frdText' | 'confluenceFolderUrl' | 'productId' | 'form';
type FieldErrors = Partial<Record<FieldKey, string>>;

const AI_NOTE = 'Fitur AI perlu konfigurasi (endpoint belum tersedia)';

export function NewProjectScreen({ productId, onCreated, onCancel }: NewProjectScreenProps) {
  const { state, createProject } = useStore();
  const activeId = productId ?? state.activeProductId ?? '';
  const product = useMemo(() => PRODUCT_APPS.find((p) => p.id === activeId) ?? null, [activeId]);

  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<ProjectMode | null>(null);
  const [frdText, setFrdText] = useState('');
  const [trdText, setTrdText] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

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

  const submit = () => {
    const pre: FieldErrors = {};
    if (!product) pre.productId = SCENARIO_MESSAGES.productUnknown;
    if (Object.keys(pre).length > 0) {
      setErrors(pre);
      return;
    }
    const result = createProject({
      title,
      productId: activeId,
      mode,
      frdText,
      trdText,
      confluenceFolderUrl: folderUrl,
    });
    if (result.ok) {
      setErrors({});
      onCreated(result.value.id);
    } else {
      setErrors(result.errors as FieldErrors);
    }
  };

  const modeOption = (value: ProjectMode, label: string) => {
    const selected = mode === value;
    return (
      <Pressable
        key={value}
        onPress={() => {
          setMode(value);
          clearError('mode');
        }}
        style={({ pressed }) => [
          styles.modeBtn,
          selected && styles.modeBtnSelected,
          pressed && styles.pressed,
        ]}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
      >
        <Text style={[styles.modeText, selected && styles.modeTextSelected]}>{label}</Text>
      </Pressable>
    );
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
        <Text style={styles.heading}>Project Scenario Baru</Text>

        <View style={styles.card}>
          <Text style={styles.labelFirst}>Produk</Text>
          <View style={styles.readOnly}>
            <Text style={styles.readOnlyText}>{product ? product.name : 'Belum ada produk dipilih'}</Text>
          </View>
          {errors.productId ? <Text style={styles.error}>{errors.productId}</Text> : null}

          <Text style={styles.label}>Judul project</Text>
          <TextInput
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              clearError('title');
            }}
            placeholder="Contoh: Transfer antar bank"
            placeholderTextColor={colors.muted}
            style={[styles.input, errors.title ? styles.inputError : null]}
          />
          {errors.title ? <Text style={styles.error}>{errors.title}</Text> : null}

          <Text style={styles.label}>Link folder Confluence (opsional)</Text>
          <TextInput
            value={folderUrl}
            onChangeText={onFolderChange}
            placeholder="https://confluence.bri.co.id/..."
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[styles.input, errors.confluenceFolderUrl ? styles.inputError : null]}
          />
          {errors.confluenceFolderUrl ? (
            <Text style={styles.error}>{errors.confluenceFolderUrl}</Text>
          ) : null}

          <Text style={styles.label}>Cara membuat scenario</Text>
          <View style={styles.modeRow}>
            {modeOption('manual', 'Buat manual')}
            {modeOption('ai', 'Generate via AI')}
          </View>
          {errors.mode ? <Text style={styles.error}>{errors.mode}</Text> : null}

          {mode === 'ai' && (
            <View>
              <Text style={styles.label}>FRD</Text>
              <TextInput
                value={frdText}
                onChangeText={(t) => {
                  setFrdText(t);
                  clearError('frdText');
                }}
                placeholder="Tempel isi dokumen FRD"
                placeholderTextColor={colors.muted}
                style={[styles.input, styles.multiline, errors.frdText ? styles.inputError : null]}
                multiline
              />
              {errors.frdText ? <Text style={styles.error}>{errors.frdText}</Text> : null}

              <Text style={styles.label}>TRD (opsional)</Text>
              <TextInput
                value={trdText}
                onChangeText={setTrdText}
                placeholder="Tempel isi dokumen TRD"
                placeholderTextColor={colors.muted}
                style={[styles.input, styles.multiline]}
                multiline
              />

              <Pressable
                onPress={undefined}
                disabled
                accessibilityRole="button"
                accessibilityState={{ disabled: true }}
                style={[styles.primaryBtn, styles.disabledBtn, styles.generateBtn]}
              >
                <Text style={styles.primaryBtnText}>Generate</Text>
              </Pressable>
              <Text style={styles.mutedSmall}>{AI_NOTE}</Text>
            </View>
          )}

          {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}

          <View style={styles.formActions}>
            {onCancel ? (
              <Pressable
                onPress={onCancel}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>Batal</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={submit}
              style={({ pressed }) => [styles.primaryBtn, styles.flex, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.primaryBtnText}>
                {mode === 'ai' ? 'Simpan sebagai Draft' : 'Simpan'}
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export default NewProjectScreen;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingBottom: 32, gap: 12 },
  heading: { color: colors.text, fontSize: 20, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  labelFirst: { color: colors.text, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 6 },
  readOnly: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  readOnlyText: { color: colors.text, fontSize: 14 },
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
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  error: { color: colors.danger, fontSize: 12, marginTop: 6 },
  mutedSmall: { color: colors.muted, fontSize: 12, marginTop: 6 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeBtn: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modeBtnSelected: { borderColor: colors.accent, backgroundColor: 'rgba(56,189,248,0.22)' },
  modeText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  modeTextSelected: { color: colors.text },
  generateBtn: { marginTop: 14 },
  disabledBtn: { opacity: 0.45 },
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
});
