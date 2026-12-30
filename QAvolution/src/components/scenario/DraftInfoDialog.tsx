// src/components/scenario/DraftInfoDialog.tsx
// Phase 13 Draft Redesign (Requirement 92): Form_Info_Draft, layar form penuh (pola ModalFrame seperti
// JiraTaskDialog) untuk mengubah nama, link folder Confluence, Jira Xray Epic, dan Jira Task project Draft. Product
// hanya ditampilkan. Aturan sama dengan + New Project: semua field wajib dan format dicek lokal lebih dulu. Epic dan
// Jira Task hanya diperiksa ke Jira bila key berubah dari yang tersimpan, jadi mengganti nama atau folder tidak butuh
// PAT Jira atau jaringan. Simpan lewat updateDraftInfo. Back sistem menutup form kecuali saat menyimpan.

import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, View } from 'react-native';

import { PRODUCT_APPS } from '../../constants/config';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { SCENARIO_MESSAGES } from '../../store/scenario';
import { useStore } from '../../store/StoreProvider';
import type { Project } from '../../types/scenario';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { haptic } from '../../utils/haptics';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { browserJiraFetch, checkJiraEpicLink } from '../../utils/jiraEpicCheck';
import { JIRA_EPIC_HOST, parseJiraEpicLink } from '../../utils/jiraEpicLink';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import { checkJiraTask, jiraTaskCheckDeps } from '../../utils/jiraTaskCheck';
import ModalFrame from '../defect/ModalFrame';
import JiraTaskField from '../JiraTaskField';
import { useSnackbar } from '../SnackbarProvider';
import { AppBar, Button, Card, Content, Field, Input, Notice } from '../ui';

export type DraftInfoDialogProps = {
  visible: boolean;
  project: Project;
  /** Personal number session untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  onClose: () => void;
};

type FieldKey = 'title' | 'confluenceFolderUrl' | 'jiraEpicLink' | 'jiraTaskKey' | 'form';
/** Pesan galat per field; `jiraTaskKey` bisa berupa kunci i18n (cek Jira) atau pesan store. */
type FieldErrors = Partial<Record<FieldKey, string>>;

/** Link Epic dari key tersimpan, atau kosong. */
export function epicLinkOf(key: string | undefined): string {
  const k = (key ?? '').trim();
  return k === '' ? '' : `https://${JIRA_EPIC_HOST}/browse/${k}`;
}

export default function DraftInfoDialog({ visible, project, personalNumber, onClose }: DraftInfoDialogProps) {
  const { updateDraftInfo } = useStore();
  const { t, tm } = useI18n();
  const snackbar = useSnackbar();
  const [title, setTitle] = useState(project.title);
  const [folderUrl, setFolderUrl] = useState(project.confluenceFolderUrl ?? '');
  const [epicLink, setEpicLink] = useState(epicLinkOf(project.jiraEpicKey));
  const [taskInput, setTaskInput] = useState(project.jiraTaskKey ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [taskErrorKey, setTaskErrorKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Setiap kali dibuka: isi kembali dari project dan galat lama dibuang.
  useEffect(() => {
    if (!visible) return;
    setTitle(project.title);
    setFolderUrl(project.confluenceFolderUrl ?? '');
    setEpicLink(epicLinkOf(project.jiraEpicKey));
    setTaskInput(project.jiraTaskKey ?? '');
    setErrors({});
    setTaskErrorKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useBackClosable(visible && !saving, onClose);

  const close = () => {
    if (!savingRef.current) onClose();
  };

  const clear = (field: FieldKey) =>
    setErrors((prev) => {
      if (!prev[field] && !prev.form) return prev;
      const next = { ...prev };
      delete next[field];
      delete next.form;
      return next;
    });

  const product = PRODUCT_APPS.find((p) => p.id === project.productId);

  const save = async () => {
    if (savingRef.current) return;
    // Format dicek lokal dulu, tanpa request (Requirement 92.2).
    const pre: FieldErrors = {};
    if (title.trim() === '') pre.title = SCENARIO_MESSAGES.titleBlank;
    if (folderUrl.trim() === '') pre.confluenceFolderUrl = FOLDER_URL_MESSAGES.blank;
    else {
      const parsed = parseConfluenceFolderUrl(folderUrl);
      if (!parsed.ok) pre.confluenceFolderUrl = parsed.message;
    }
    const epic = parseJiraEpicLink(epicLink);
    if (!epic.ok) pre.jiraEpicLink = epic.message;
    const taskKey = taskInput.trim() === '' ? null : parseJiraIssueKey(taskInput);
    const taskFormatKey = taskInput.trim() === '' ? 'sc.new.jiraTaskRequired' : taskKey === null ? 'defect.sit.invalid' : null;
    setTaskErrorKey(taskFormatKey);
    if (Object.keys(pre).length > 0 || taskFormatKey !== null || !epic.ok || taskKey === null) {
      haptic.error();
      setErrors(pre);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      let warning: string | null = null;
      // Requirement 92.3: Epic hanya diperiksa ke Jira bila key berubah.
      if (epic.key !== (project.jiraEpicKey ?? '').trim()) {
        const check = await checkJiraEpicLink(epicLink, {
          loadPat: () => jiraCredentials.load(personalNumber),
          fetchFn: browserJiraFetch,
        });
        if (!mountedRef.current) return;
        if (check.status === 'invalid') {
          haptic.error();
          setErrors({ jiraEpicLink: check.message });
          return;
        }
        if (check.status === 'warning') warning = check.message;
      }
      // Requirement 92.4: Jira Task hanya diperiksa ke Jira bila key berubah; judul lama dipertahankan bila tidak.
      let taskTitle: string | null = project.jiraTaskTitle ?? null;
      if (taskKey !== project.jiraTaskKey) {
        const task = await checkJiraTask(taskInput, jiraTaskCheckDeps(personalNumber));
        if (!mountedRef.current) return;
        if (!task.ok) {
          haptic.error();
          setTaskErrorKey(task.errorKey);
          return;
        }
        taskTitle = task.title;
      }
      const res = updateDraftInfo(project.id, {
        title,
        confluenceFolderUrl: folderUrl,
        jiraEpicKey: epic.key,
        jiraTaskKey: taskKey,
        jiraTaskTitle: taskTitle,
      });
      if (!res.ok) {
        haptic.error();
        const { jiraEpicKey, ...rest } = res.errors;
        setErrors({ ...(rest as FieldErrors), ...(jiraEpicKey ? { jiraEpicLink: jiraEpicKey } : {}) });
        return;
      }
      haptic.success();
      // Peringatan Epic (mis. PAT belum ada) menggantikan notifikasi sukses, karena form langsung tertutup.
      snackbar.show(warning !== null ? tm(warning) : t('sc.draftInfo.saved'));
      onClose();
    } finally {
      savingRef.current = false;
      if (mountedRef.current) setSaving(false);
    }
  };

  const err = (field: FieldKey): string | undefined => (errors[field] ? tm(errors[field]) : undefined);
  const taskError = taskErrorKey !== null ? t(taskErrorKey) : err('jiraTaskKey');
  // Galat store di luar field yang dikenal (status, project tidak ada) tampil sebagai pesan form.
  const formError = errors.form ?? (errors as Record<string, string>).status ?? (errors as Record<string, string>).projectId;

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <ModalFrame>
        <AppBar title={t('sc.draftInfo.title')} onBack={close} backLabel={t('sc.draftInfo.back')} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <Content>
            <Card style={{ gap: 16 }}>
              <Field label={t('sc.lbl.product')}>
                <Input editable={false} value={product ? product.name : project.productId} />
              </Field>
              <Field label={t('sc.new.titleLabel')} error={err('title')}>
                <Input
                  value={title}
                  onChangeText={(v) => {
                    setTitle(v);
                    clear('title');
                  }}
                  placeholder={t('sc.new.titlePh')}
                  editable={!saving}
                  invalid={!!errors.title}
                />
              </Field>
              <Field label={t('sc.new.folder')} error={err('confluenceFolderUrl')}>
                <Input
                  value={folderUrl}
                  onChangeText={(v) => {
                    setFolderUrl(v);
                    clear('confluenceFolderUrl');
                  }}
                  placeholder={t('sc.new.folderPh')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!saving}
                  invalid={!!errors.confluenceFolderUrl}
                />
              </Field>
              <Field label={t('sc.new.epic')} error={err('jiraEpicLink')}>
                <Input
                  value={epicLink}
                  onChangeText={(v) => {
                    setEpicLink(v);
                    clear('jiraEpicLink');
                  }}
                  placeholder={t('sc.new.epicPh')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!saving}
                  invalid={!!errors.jiraEpicLink}
                />
              </Field>
              <JiraTaskField
                value={taskInput}
                onChangeText={(v) => {
                  setTaskInput(v);
                  setTaskErrorKey(null);
                  clear('jiraTaskKey');
                }}
                error={taskError}
                editable={!saving}
              />
              {formError ? <Notice text={tm(formError)} tone="danger" icon="alert-circle-outline" /> : null}
              <View style={{ gap: 10 }}>
                <Button
                  block
                  label={t('common.save')}
                  loading={saving}
                  loadingLabel={t('common.saving')}
                  disabled={saving}
                  onPress={() => void save()}
                />
                <Button block label={t('common.cancel')} variant="secondary" disabled={saving} onPress={close} />
              </View>
            </Card>
          </Content>
        </KeyboardAvoidingView>
      </ModalFrame>
    </Modal>
  );
}
