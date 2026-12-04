import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, ErrorText, Input, Txt } from './ui';
import { useSnackbar } from './SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { jiraCredentials, maskJiraPat } from '../utils/jiraCredentials';
import { testJiraConnection } from '../services/jira';
import type { JiraFailureReason, JiraFetchFn } from '../services/jira';

export type JiraSettingsCardProps = {
  session: { personalNumber: string } | null;
};

// Pesan kegagalan per alasan. Kunci i18n ada di locales/profile.ts.
const REASON_KEY: Record<JiraFailureReason, string> = {
  unauthorized: 'jira.test.unauthorized',
  network: 'jira.test.network',
  unknown: 'jira.test.unknown',
};

// Fetch global dipakai di UI. Dibungkus agar sesuai dengan tipe JiraFetchFn.
const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

type Note = { key: string; ok: boolean };

// Keadaan PAT yang tampil. Token asli tidak disimpan di state, hanya bentuk masked-nya.
type PatView = { saved: boolean; hint: string };

/** Kartu PAT Jira: simpan PAT di penyimpanan terpisah dari PAT Confluence, lalu tes koneksi. */
export default function JiraSettingsCard({ session }: JiraSettingsCardProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();
  const pn = session ? session.personalNumber : '';

  const [view, setView] = useState<PatView>({ saved: false, hint: '' });
  // Field input tampil saat belum ada PAT, atau saat Replace PAT ditekan.
  const [replacing, setReplacing] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  const refresh = useCallback(async () => {
    const stored = await jiraCredentials.load(pn);
    setView({
      saved: stored !== null,
      hint: stored !== null ? maskJiraPat(stored) : '',
    });
  }, [pn]);

  useEffect(() => {
    let active = true;
    void jiraCredentials.load(pn).then((stored) => {
      if (!active) return;
      setView({ saved: stored !== null, hint: stored !== null ? maskJiraPat(stored) : '' });
    });
    return () => {
      active = false;
    };
  }, [pn]);

  const showInput = !view.saved || replacing;

  const onSave = async () => {
    if (busy) return;
    setNote(null);
    if (token.trim() === '') {
      haptic.error();
      setNote({ key: 'jira.tokenBlank', ok: false });
      return;
    }
    setBusy(true);
    try {
      const ok = await jiraCredentials.save(pn, token);
      if (ok) {
        haptic.success();
        setToken('');
        setReplacing(false);
        await refresh();
        setNote({ key: 'jira.saved', ok: true });
      } else {
        haptic.error();
        setNote({ key: 'jira.saveFailed', ok: false });
      }
    } finally {
      setBusy(false);
    }
  };

  // Hapus PAT, lalu kembali ke field input dengan snackbar konfirmasi.
  const onDelete = async () => {
    if (busy) return;
    setNote(null);
    setBusy(true);
    try {
      const ok = await jiraCredentials.clear(pn);
      if (ok) {
        haptic.success();
        setToken('');
        setReplacing(false);
        await refresh();
        snackbar.show(t('jira.deleted'));
      } else {
        haptic.error();
        setNote({ key: 'jira.deleteFailed', ok: false });
      }
    } finally {
      setBusy(false);
    }
  };

  const onReplace = () => {
    if (busy) return;
    setNote(null);
    setToken('');
    setReplacing(true);
  };

  const onCancelReplace = () => {
    setToken('');
    setReplacing(false);
    setNote(null);
  };

  // Tes memakai PAT yang diketik bila ada; bila kosong, memakai PAT yang tersimpan.
  const onTest = async () => {
    if (busy) return;
    setNote(null);
    const typed = token.trim();
    const pat = typed !== '' ? typed : await jiraCredentials.load(pn);
    if (pat === null || pat === '') {
      haptic.error();
      setNote({ key: 'jira.tokenBlank', ok: false });
      return;
    }
    setBusy(true);
    try {
      const result = await testJiraConnection(globalFetch, pat);
      if (result.ok) {
        haptic.success();
        snackbar.show(t('jira.test.ok'));
      } else {
        haptic.error();
        setNote({ key: REASON_KEY[result.reason], ok: false });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginTop: 0 }}>
      <Txt variant="title">{t('jira.title')}</Txt>
      <Txt variant="sub">{view.saved ? t('jira.status.saved') : t('jira.status.missing')}</Txt>

      {showInput ? (
        <View style={{ gap: 12 }}>
          <Txt variant="small">{t('jira.howTo')}</Txt>
          <Input
            value={token}
            onChangeText={setToken}
            placeholder={t('jira.token')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={!busy}
            accessibilityLabel={t('jira.token')}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              label={t('jira.save')}
              onPress={onSave}
              disabled={busy}
              loading={busy}
            />
            {replacing ? (
              <Button
                style={{ flex: 1 }}
                variant="secondary"
                label={t('conf.cancel')}
                onPress={onCancelReplace}
                disabled={busy}
              />
            ) : null}
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="lock-closed-outline" size={16} color={c.ink3} />
            <Txt variant="mono" accessibilityLabel={t('jira.status.saved')}>
              {view.hint}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('jira.replace')}
              onPress={onReplace}
              disabled={busy}
            />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              label={t('jira.delete')}
              onPress={onDelete}
              disabled={busy}
            />
          </View>
        </View>
      )}

      <Button
        variant="secondary"
        icon="pulse-outline"
        label={t('jira.test')}
        onPress={onTest}
        disabled={busy}
        loading={busy}
      />

      {note === null ? null : note.ok ? (
        <Txt variant="sub" color={c.ok} accessibilityLiveRegion="polite">
          {t(note.key)}
        </Txt>
      ) : (
        <ErrorText text={t(note.key)} />
      )}
    </Card>
  );
}
