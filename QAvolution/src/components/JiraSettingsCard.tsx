import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Input, Txt } from './ui';
import { useSnackbar } from './SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { jiraCredentials, maskJiraPat } from '../utils/jiraCredentials';
import { testJiraConnection } from '../services/jira';
import type { JiraFailureReason, JiraFetchFn } from '../services/jira';
import { validateAndStoreJiraPat } from '../services/jiraPatValidator';
import type { JiraPatFailureReason, JiraPatValidatorDeps } from '../services/jiraPatValidator';
import PatGateModal from './PatGateModal';
import type { PatGatePurpose } from './PatGateModal';

export type JiraSettingsCardProps = {
  session: { personalNumber: string } | null;
};

// Pesan kegagalan per alasan. Kunci i18n ada di locales/profile.ts.
const REASON_KEY: Record<JiraFailureReason, string> = {
  unauthorized: 'jira.test.unauthorized',
  network: 'jira.test.network',
  unknown: 'jira.test.unknown',
};

// Pesan untuk hasil Simpan & Kunci: alasan tes ditambah PAT kosong dan gagal simpan.
const SAVE_REASON_KEY: Record<JiraPatFailureReason, string> = {
  blank: 'jira.tokenBlank',
  saveFailed: 'jira.saveFailed',
  ...REASON_KEY,
};

// Fetch global dipakai di UI. Dibungkus agar sesuai dengan tipe JiraFetchFn.
const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

// Dependensi Simpan & Kunci: tes koneksi lalu simpan.
const jiraPatDeps: JiraPatValidatorDeps = {
  testConnection: (pat) => testJiraConnection(globalFetch, pat),
  save: (pn, token) => jiraCredentials.save(pn, token),
};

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
  // Replace dan Delete wajib password BRIAM dulu (Req 71.1, 71.2). Tanpa OTP.
  const [gate, setGate] = useState<PatGatePurpose | null>(null);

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

  // Hasil simpan, hapus, dan tes koneksi tampil sebagai snackbar, bukan teks di bawah tombol (Req 62).
  const onSave = async () => {
    if (busy) return;
    if (token.trim() === '') {
      haptic.error();
      snackbar.show(t('jira.tokenBlank'));
      return;
    }
    setBusy(true);
    try {
      // Tes koneksi dulu dengan PAT yang diketik; save hanya dipanggil bila tes lolos (Req 50).
      // Saat Replace, PAT lama tidak dihapus dan tetap tersimpan sampai PAT baru lolos.
      const r = await validateAndStoreJiraPat(jiraPatDeps, pn, token);
      if (r.ok) {
        haptic.success();
        setToken('');
        setReplacing(false);
        await refresh();
        // Kunci bersama dengan ConfluenceSettingsCard: "PAT saved and locked".
        snackbar.show(t('conf.status.locked'));
      } else {
        haptic.error();
        // Input dibiarkan agar pengguna bisa memperbaiki PAT. Tidak ada penulisan saat gagal tes.
        snackbar.show(t(SAVE_REASON_KEY[r.reason]));
      }
    } catch {
      haptic.error();
      snackbar.show(t('jira.test.unknown'));
    } finally {
      setBusy(false);
    }
  };

  // Hapus PAT, lalu kembali ke field input dengan snackbar konfirmasi. Hanya dipanggil setelah password benar.
  const deletePat = async () => {
    if (busy) return;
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
        snackbar.show(t('jira.deleteFailed'));
      }
    } finally {
      setBusy(false);
    }
  };

  const openGate = (purpose: PatGatePurpose) => {
    if (busy) return;
    setGate(purpose);
  };

  const closeGate = () => setGate(null);

  // Dipanggil hanya setelah password benar di PatGateModal.
  const onGateVerified = () => {
    const purpose = gate;
    closeGate();
    if (purpose === 'replace') {
      setToken('');
      setReplacing(true);
    } else if (purpose === 'delete') {
      void deletePat();
    }
  };

  const onCancelReplace = () => {
    setToken('');
    setReplacing(false);
  };

  // Tes memakai PAT yang diketik bila ada; bila kosong, memakai PAT yang tersimpan.
  const onTest = async () => {
    if (busy) return;
    const typed = token.trim();
    const pat = typed !== '' ? typed : await jiraCredentials.load(pn);
    if (pat === null || pat === '') {
      haptic.error();
      snackbar.show(t('jira.tokenBlank'));
      return;
    }
    setBusy(true);
    try {
      const result = await testJiraConnection(globalFetch, pat);
      if (result.ok) {
        haptic.success();
        // Sama dengan Confluence: "Connected as <nama>". Tanpa nama sama sekali, pakai teks sukses umum.
        snackbar.show(
          result.displayName
            ? t('conf.status.connected', { name: result.displayName })
            : t('jira.test.ok'),
        );
      } else {
        haptic.error();
        snackbar.show(t(REASON_KEY[result.reason]));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginTop: 0 }}>
      <Txt variant="title">{t('jira.title')}</Txt>
      <Txt variant="sub">{view.saved ? t('conf.status.locked') : t('jira.status.missing')}</Txt>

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
          <Txt variant="small">{t('conf.testedFirst')}</Txt>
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
            <Txt variant="mono" accessibilityLabel={t('conf.status.locked')}>
              {view.hint}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('jira.replace')}
              onPress={() => openGate('replace')}
              disabled={busy}
            />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              label={t('jira.delete')}
              onPress={() => openGate('delete')}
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

      <PatGateModal
        visible={gate !== null}
        personalNumber={pn}
        purpose={gate ?? 'replace'}
        target="jira"
        requireOtp={false}
        onVerified={onGateVerified}
        onCancel={closeGate}
      />
    </Card>
  );
}
