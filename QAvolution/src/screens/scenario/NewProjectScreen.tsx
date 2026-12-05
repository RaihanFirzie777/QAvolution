// src/screens/scenario/NewProjectScreen.tsx
// Phase 4: form "Project Scenario Baru" (R1, R13).
//
// - Produk ditampilkan read-only dari produk aktif.
// - Pilihan cara: "Buat manual" (judul + produk saja) atau "Generate via AI"
//   (FRD wajib, TRD opsional, tombol "Generate" nonaktif).
// - Link folder Confluence wajib di kedua mode (Requirement 43.3), divalidasi inline oleh parser.
// - "Simpan" memanggil createProject; error per field tampil di bawah input,
//   sukses memanggil onCreated(projectId) untuk lanjut ke langkah `editor`.

import React, { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Chip, Content, Field, Input, Notice, Screen, Txt } from '../../components/ui';
import { AI_GENERATION_ENABLED, PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { ProjectMode } from '../../types/scenario';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { haptic } from '../../utils/haptics';
import { runOnce } from '../../utils/singleFlight';

export type NewProjectScreenProps = {
  /** Produk yang dipakai; default produk aktif di store. */
  productId?: string;
  /** Dipanggil setelah project Draft tersimpan; flow lanjut ke `editor`. */
  onCreated: (projectId: string) => void;
  /** Dipanggil setelah `Simpan ke Draft` berhasil; flow menutup ke Dashboard tanpa membuka editor. */
  onSavedDraft?: () => void;
  /** Opsional: menutup form tanpa menyimpan. */
  onCancel?: () => void;
};

type FieldKey = 'title' | 'mode' | 'frdText' | 'confluenceFolderUrl' | 'productId' | 'form';
type FieldErrors = Partial<Record<FieldKey, string>>;
type SubmitKind = 'continue' | 'draft';

export function NewProjectScreen({ productId, onCreated, onSavedDraft, onCancel }: NewProjectScreenProps) {
  const { state, createProject } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const activeId = productId ?? state.activeProductId ?? '';
  const product = useMemo(() => PRODUCT_APPS.find((p) => p.id === activeId) ?? null, [activeId]);

  const [title, setTitle] = useState('');
  const [mode, setMode] = useState<ProjectMode | null>(AI_GENERATION_ENABLED ? null : 'manual');
  const [frdText, setFrdText] = useState('');
  const [trdText, setTrdText] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState<SubmitKind | null>(null);
  const savingRef = useRef(false);

  const err = (field: FieldKey): string | undefined => (errors[field] ? tm(errors[field]) : undefined);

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
        saveProject(kind);
      } finally {
        setSaving(null);
      }
    });
  };

  const saveProject = (kind: SubmitKind) => {
    const pre: FieldErrors = {};
    if (!product) pre.productId = SCENARIO_MESSAGES.productUnknown;
    // Folder wajib diisi (Requirement 43.3). Pemeriksaan ini mencegah simpan saat link kosong.
    if (folderUrl.trim().length === 0) pre.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank;
    if (Object.keys(pre).length > 0) {
      haptic.error();
      setErrors(pre);
      return;
    }
    const result = createProject(
      {
        title,
        productId: activeId,
        mode,
        frdText,
        trdText,
        confluenceFolderUrl: folderUrl,
      },
      kind === 'draft' ? 'draft' : 'create',
    );
    if (result.ok) {
      setErrors({});
      haptic.success();
      if (kind === 'draft') {
        snackbar.show(t('sc.snack.draftSaved'));
        onSavedDraft?.();
      } else {
        snackbar.show(t('sc.snack.projectSaved'));
        onCreated(result.value.id);
      }
    } else {
      haptic.error();
      setErrors(result.errors as FieldErrors);
    }
  };

  const modeOption = (value: ProjectMode, label: string) => (
    <Chip
      key={value}
      label={label}
      selected={mode === value}
      flex
      onPress={() => {
        setMode(value);
        clearError('mode');
      }}
    />
  );

  return (
    <Screen>
      <AppBar title={t('sc.new.title')} onBack={onCancel} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }}>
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

            <Field label={t('sc.new.how')} error={err('mode')}>
              <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
                {modeOption('manual', t('sc.mode.manual'))}
                {AI_GENERATION_ENABLED && modeOption('ai', t('sc.mode.ai'))}
              </View>
            </Field>

            {AI_GENERATION_ENABLED && mode === 'ai' && (
              <>
                <Field label="FRD" error={err('frdText')}>
                  <Input
                    value={frdText}
                    onChangeText={(v) => {
                      setFrdText(v);
                      clearError('frdText');
                    }}
                    placeholder={t('sc.new.frdPh')}
                    invalid={!!errors.frdText}
                    multiline
                  />
                </Field>

                <Field label={t('sc.new.trd')}>
                  <Input value={trdText} onChangeText={setTrdText} placeholder={t('sc.new.trdPh')} multiline />
                </Field>

                <View style={{ gap: 6 }}>
                  <Button label={t('sc.new.generate')} variant="secondary" disabled />
                  <Txt variant="small">{t('sc.aiNote')}</Txt>
                </View>
              </>
            )}

            {errors.form ? <Notice text={tm(errors.form)} tone="danger" icon="alert-circle-outline" /> : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {onCancel ? <Button label={t('common.cancel')} variant="secondary" onPress={onCancel} /> : null}
              <Button
                label={t('sc.draft.save')}
                variant="secondary"
                loading={saving === 'draft'}
                loadingLabel={t('common.saving')}
                disabled={saving !== null}
                onPress={() => submit('draft')}
                style={{ flex: 1, minWidth: 120 }}
              />
              <Button
                label={AI_GENERATION_ENABLED && mode === 'ai' ? t('sc.new.saveDraft') : t('common.save')}
                loading={saving === 'continue'}
                loadingLabel={t('common.saving')}
                disabled={saving !== null}
                onPress={() => submit('continue')}
                style={{ flex: 1, minWidth: 120 }}
              />
            </View>
          </Card>
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export default NewProjectScreen;
