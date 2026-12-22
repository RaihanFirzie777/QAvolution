import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Divider, Field, Input, Txt } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { jiraCredentials } from '../utils/jiraCredentials';
import { parseJiraEpicLink } from '../utils/jiraEpicLink';
import { filterRelevantFields } from '../utils/jiraFieldFilter';
import { createJiraClient, type JiraIssueSummary, type JiraNamedItem } from '../services/jiraClient';
import type { JiraFetchFn } from '../services/jira';
import type { ClientResult } from '../services/confluence';

export type JiraDiscoveryCardProps = {
  session: { personalNumber: string } | null;
};

// Fetch global dipakai di UI. Dibungkus agar sesuai dengan tipe JiraFetchFn.
const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

// Hasil satu permintaan baca. Pesan galat dari klien tetap Bahasa Indonesia dan diterjemahkan saat tampil.
type Outcome<T> = { ok: true; value: T } | { ok: false; message: string };

type DiscoveryResult = {
  myself: Outcome<{ displayName: string | null }>;
  issue: Outcome<JiraIssueSummary>;
  fields: Outcome<{ relevant: JiraNamedItem[]; total: number }>;
};

function toOutcome<T>(r: ClientResult<T>): Outcome<T> {
  return r.ok ? { ok: true, value: r.value } : { ok: false, message: r.message };
}

/**
 * Tes koneksi Jira baca saja (Phase 9 task 119.2). Menampilkan akun, tipe dan judul epic, serta
 * ID field yang namanya dibutuhkan. Hanya GET yang dikirim. PAT dibaca dari penyimpanan dan tidak
 * pernah masuk ke state atau tampilan.
 */
export default function JiraDiscoveryCard({ session }: JiraDiscoveryCardProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const pn = session ? session.personalNumber : '';

  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  // Pesan galat dari validasi link (Bahasa Indonesia, diterjemahkan saat tampil).
  const [linkError, setLinkError] = useState<string | null>(null);
  const [result, setResult] = useState<DiscoveryResult | null>(null);

  const run = async () => {
    if (busy) return;
    const parsed = parseJiraEpicLink(link);
    if (!parsed.ok) {
      haptic.error();
      setLinkError(parsed.message);
      setResult(null);
      return;
    }
    setLinkError(null);
    setBusy(true);
    try {
      const client = createJiraClient(() => jiraCredentials.load(pn), globalFetch);
      const [myself, issue, fields] = await Promise.all([
        client.getMyself(),
        client.getIssue(parsed.key),
        client.listFields(),
      ]);
      const fieldsOutcome = toOutcome(fields);
      const next: DiscoveryResult = {
        myself: toOutcome(myself),
        issue: toOutcome(issue),
        fields: fieldsOutcome.ok
          ? { ok: true, value: { relevant: filterRelevantFields(fieldsOutcome.value), total: fieldsOutcome.value.length } }
          : fieldsOutcome,
      };
      setResult(next);
      if (next.myself.ok && next.issue.ok && next.fields.ok) haptic.success();
      else haptic.error();
    } catch {
      haptic.error();
      setLinkError('Terjadi kesalahan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Txt variant="title">{t('prof.disc.title')}</Txt>
      <Txt variant="sub">{t('prof.disc.desc')}</Txt>

      <Field label={t('prof.disc.epicLabel')} error={linkError === null ? null : tm(linkError)}>
        <Input
          value={link}
          onChangeText={setLink}
          placeholder={t('prof.disc.epicPlaceholder')}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          invalid={linkError !== null}
          accessibilityLabel={t('prof.disc.epicLabel')}
        />
      </Field>

      <Button
        variant="secondary"
        icon="search-outline"
        label={busy ? t('prof.disc.running') : t('prof.disc.run')}
        onPress={run}
        disabled={busy}
        loading={busy}
      />

      {result ? (
        <View style={{ gap: 12 }}>
          <Divider />

          <View style={{ gap: 2 }}>
            <Txt variant="label">{t('prof.disc.myself')}</Txt>
            {result.myself.ok ? (
              <Txt variant="rowTitle">{result.myself.value.displayName ?? t('prof.disc.myselfNoName')}</Txt>
            ) : (
              <Txt variant="sub" color={c.danger}>{tm(result.myself.message)}</Txt>
            )}
          </View>

          <View style={{ gap: 2 }}>
            <Txt variant="label">{t('prof.disc.epic')}</Txt>
            {result.issue.ok ? (
              <>
                <Txt variant="mono">{result.issue.value.key}</Txt>
                <Txt variant="sub">{t('prof.disc.issueType', { type: result.issue.value.issueTypeName })}</Txt>
                <Txt variant="sub">
                  {result.issue.value.summary !== ''
                    ? t('prof.disc.issueSummary', { summary: result.issue.value.summary })
                    : t('prof.disc.noSummary')}
                </Txt>
              </>
            ) : (
              <Txt variant="sub" color={c.danger}>{tm(result.issue.message)}</Txt>
            )}
          </View>

          <View style={{ gap: 6 }}>
            <Txt variant="label">{t('prof.disc.fields')}</Txt>
            {result.fields.ok ? (
              <>
                <Txt variant="meta">
                  {t('prof.disc.fieldsCount', { n: result.fields.value.relevant.length, total: result.fields.value.total })}
                </Txt>
                {result.fields.value.relevant.length === 0 ? (
                  <Txt variant="sub">{t('prof.disc.fieldsEmpty')}</Txt>
                ) : (
                  result.fields.value.relevant.map((f) => (
                    <View key={f.id} style={{ gap: 2 }}>
                      <Txt variant="rowTitle">{f.name}</Txt>
                      <Txt variant="mono">{f.id}</Txt>
                    </View>
                  ))
                )}
              </>
            ) : (
              <Txt variant="sub" color={c.danger}>{tm(result.fields.message)}</Txt>
            )}
          </View>
        </View>
      ) : null}
    </Card>
  );
}
