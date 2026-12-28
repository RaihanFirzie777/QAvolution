// Phase 12 (task 52.3, Requirement 50.4 sampai 50.7): dialog layar penuh untuk menambah atau mengubah Jira Task
// project dari Detail Project. Pola ModalFrame (Modal edge-to-edge). Input berisi key saat ini setiap kali dialog
// dibuka. Simpan memeriksa input dengan checkJiraTask; berhasil memanggil onSaved({ key, title }), gagal menampilkan
// pesan di bawah input dan dialog tetap terbuka. Back sistem menutup dialog tanpa menyimpan, kecuali saat pemeriksaan
// berjalan. Tanpa dialog sistem.
import React, { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import type { ProjectJiraTask } from '../store/scenario';
import { checkJiraTask, jiraTaskCheckDeps } from '../utils/jiraTaskCheck';
import ModalFrame from './defect/ModalFrame';
import { AppBar, Button, Card, Content, Field, Input } from './ui';

export type JiraTaskDialogProps = {
  visible: boolean;
  /** Key Jira Task project saat ini; null bila belum ada. */
  initialKey: string | null;
  /** Personal number session untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  onClose: () => void;
  onSaved: (task: ProjectJiraTask) => void;
};

export default function JiraTaskDialog({ visible, initialKey, personalNumber, onClose, onSaved }: JiraTaskDialogProps) {
  const { t } = useI18n();
  const [input, setInput] = useState(initialKey ?? '');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Setiap kali dibuka: input kembali ke key saat ini dan galat lama dibuang.
  useEffect(() => {
    if (!visible) return;
    setInput(initialKey ?? '');
    setErrorKey(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Back sistem menutup dialog tanpa menyimpan, tidak saat pemeriksaan berjalan (Requirement 50.7).
  useBackClosable(visible && !checking, onClose);

  const close = () => {
    if (!checkingRef.current) onClose();
  };

  const save = async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    setErrorKey(null);
    try {
      const checked = await checkJiraTask(input, jiraTaskCheckDeps(personalNumber));
      if (!mountedRef.current) return;
      if (checked.ok) onSaved({ key: checked.key, title: checked.title });
      else setErrorKey(checked.errorKey);
    } finally {
      checkingRef.current = false;
      if (mountedRef.current) setChecking(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <ModalFrame>
        <AppBar title={t('hist.project.jiraTask.dialog.title')} onBack={close} backLabel={t('hist.project.jiraTask.dialog.back')} />
        <Content>
          <Card style={{ gap: 16 }}>
            <Field label={t('hist.project.jiraTask.dialog.input')} error={errorKey !== null ? t(errorKey) : null}>
              <Input
                value={input}
                onChangeText={(v) => {
                  setInput(v);
                  if (errorKey !== null) setErrorKey(null);
                }}
                placeholder={t('hist.project.jiraTask.dialog.placeholder')}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!checking}
                invalid={errorKey !== null}
                returnKeyType="done"
                onSubmitEditing={() => void save()}
                accessibilityLabel={t('hist.project.jiraTask.dialog.input')}
              />
            </Field>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
              <Button variant="secondary" label={t('common.cancel')} disabled={checking} onPress={close} />
              <Button
                variant="primary"
                label={t('hist.project.jiraTask.dialog.save')}
                loading={checking}
                loadingLabel={t('hist.project.jiraTask.dialog.checking')}
                onPress={() => void save()}
              />
            </View>
          </Card>
        </Content>
      </ModalFrame>
    </Modal>
  );
}
