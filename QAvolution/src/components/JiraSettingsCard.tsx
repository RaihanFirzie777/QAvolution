import React, { useEffect, useState } from 'react';
import { Button, Card, ErrorText, Input, Txt } from './ui';
import { useSnackbar } from './SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { jiraCredentials } from '../utils/jiraCredentials';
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

/** Kartu PAT Jira: simpan PAT di penyimpanan terpisah dari PAT Confluence, lalu tes koneksi. */
export default function JiraSettingsCard({ session }: JiraSettingsCardProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();
  const pn = session ? session.personalNumber : '';

  const [token, setToken] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);

  useEffect(() => {
    let active = true;
    void jiraCredentials.load(pn).then((stored) => {
      if (active) setSaved(stored !== null);
    });
    return () => {
      active = false;
    };
  }, [pn]);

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
        setSaved(true);
        setNote({ key: 'jira.saved', ok: true });
      } else {
        haptic.error();
        setNote({ key: 'jira.saveFailed', ok: false });
      }
    } finally {
      setBusy(false);
    }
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
      <Txt variant="sub">{saved ? t('jira.status.saved') : t('jira.status.missing')}</Txt>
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

      <Button label={t('jira.save')} onPress={onSave} disabled={busy} />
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
