import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Button, Card, Divider, ErrorText, Input, Txt } from './ui';
import { useSnackbar } from './SnackbarProvider';
import { useI18n } from '../i18n/I18nProvider';
import { useTheme } from '../theme/ThemeProvider';
import { haptic } from '../utils/haptics';
import { confluenceClient, CONFLUENCE_MESSAGES } from '../services/confluence';
import { resolveAuth } from '../services/confluencePublish';
import { PAT_VALIDATOR_MESSAGES, validateAndStorePat } from '../services/patValidator';
import { CONFLUENCE_CONNECTION_TEST_URL } from '../constants/config';
import { confluenceCredentials } from '../utils/confluenceCredentials';
import { deriveLockState, maskedHint } from '../utils/patLock';
import type { PatLockState } from '../utils/patLock';
import PatGateModal from './PatGateModal';
import type { PatGatePurpose } from './PatGateModal';

export type ConfluenceSettingsCardProps = {
  session: { personalNumber: string; tokenId: string } | null;
};

// Keadaan PAT yang dibaca dari penyimpanan. Token asli tidak disimpan di state, hanya hint-nya.
type PatView = { ready: boolean; lockState: PatLockState; hint: string };

const EMPTY_VIEW: PatView = { ready: false, lockState: 'missing', hint: '' };

const patDeps = {
  client: confluenceClient,
  credentials: confluenceCredentials,
  now: () => Date.now(),
};

async function readPatView(personalNumber: string): Promise<PatView> {
  if (personalNumber === '') return { ready: true, lockState: 'missing', hint: '' };
  try {
    const [cred, meta] = await Promise.all([
      confluenceCredentials.load(personalNumber),
      confluenceCredentials.loadMeta(personalNumber),
    ]);
    return {
      ready: true,
      lockState: deriveLockState(cred !== null, meta),
      hint: cred !== null ? maskedHint(cred.token) : '',
    };
  } catch {
    return { ready: true, lockState: 'missing', hint: '' };
  }
}

/** Kartu PAT Confluence: PAT terkunci di balik gerbang password (tanpa OTP), lalu tes koneksi. */
export default function ConfluenceSettingsCard({ session }: ConfluenceSettingsCardProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const snackbar = useSnackbar();
  const pn = session ? session.personalNumber : '';

  const [pat, setPat] = useState<PatView>(EMPTY_VIEW);
  const [replacing, setReplacing] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenBusy, setTokenBusy] = useState(false);

  const [gate, setGate] = useState<PatGatePurpose | null>(null);
  // Tujuan gerbang dibaca dari ref saat verifikasi selesai, agar tidak bergantung pada closure lama.
  const gateRef = useRef<PatGatePurpose | null>(null);

  const [testing, setTesting] = useState(false);

  const refreshPat = useCallback(async () => {
    setPat(await readPatView(pn));
  }, [pn]);

  useEffect(() => {
    void refreshPat();
  }, [refreshPat]);

  const { ready, lockState, hint } = pat;
  const showInput = ready && (lockState === 'missing' || replacing);

  // Baris status: "Belum ada PAT" saat kosong, "PAT tersimpan & terkunci" saat PAT tersimpan (Req 79.2).
  const statusText = !ready
    ? ''
    : lockState === 'missing'
      ? t('conf.status.missing')
      : t('conf.status.locked');

  // Hasil simpan, hapus, dan tes koneksi tampil sebagai snackbar, bukan teks di bawah tombol (Req 62).
  // Pesan dari service dan validator lewat tm, sama seperti sebelumnya.
  const onSave = async () => {
    if (tokenBusy) return;
    if (tokenInput.trim() === '') {
      haptic.error();
      snackbar.show(tm(PAT_VALIDATOR_MESSAGES.tokenBlank));
      return;
    }
    setTokenBusy(true);
    try {
      // Validasi dulu lewat CONFLUENCE_CONNECTION_TEST_URL; PAT yang ditolak tidak pernah ditulis.
      const r = await validateAndStorePat(patDeps, pn, tokenInput);
      if (r.ok) {
        haptic.success();
        setTokenInput('');
        setReplacing(false);
        // Kunci bersama dengan JiraSettingsCard: "PAT saved and locked".
        snackbar.show(t('conf.status.locked'));
      } else {
        haptic.error();
        // Input dibiarkan agar pengguna bisa memperbaiki token. PAT lama tidak tersentuh.
        snackbar.show(tm(r.message));
      }
      await refreshPat();
    } catch {
      haptic.error();
      snackbar.show(tm(CONFLUENCE_MESSAGES.network));
    } finally {
      setTokenBusy(false);
    }
  };

  const onTest = async () => {
    if (testing) return;
    // Tes koneksi selalu ke URL tetap, tidak membaca link folder (Requirement 31.2).
    setTesting(true);
    try {
      const r = await resolveAuth(
        confluenceClient,
        CONFLUENCE_CONNECTION_TEST_URL,
        session ? { tokenId: session.tokenId } : null,
        () => confluenceCredentials.load(pn),
        () => confluenceCredentials.markExpired(pn),
      );
      if (r.ok) {
        haptic.success();
        await confluenceCredentials.markVerified(pn, Date.now());
        // Hasil tes tetap snackbar (Req 79.3); status kartu tetap "PAT tersimpan & terkunci".
        snackbar.show(tm(CONFLUENCE_MESSAGES.connectedAs(r.displayName)));
      } else {
        haptic.error();
        snackbar.show(tm(r.message));
      }
      await refreshPat();
    } catch {
      haptic.error();
      snackbar.show(tm(CONFLUENCE_MESSAGES.network));
    } finally {
      setTesting(false);
    }
  };

  const openGate = (purpose: PatGatePurpose) => {
    if (tokenBusy) return;
    gateRef.current = purpose;
    setGate(purpose);
  };

  const closeGate = () => {
    gateRef.current = null;
    setGate(null);
  };

  const deletePat = async () => {
    if (tokenBusy) return;
    setTokenBusy(true);
    try {
      await confluenceCredentials.clear(pn);
      setTokenInput('');
      setReplacing(false);
      await refreshPat();
      haptic.success();
      snackbar.show(t('conf.deleted'));
    } finally {
      setTokenBusy(false);
    }
  };

  // Dipanggil hanya setelah password benar di PatGateModal. Replace membuka field PAT baru;
  // Delete langsung menghapus PAT tanpa konfirmasi kedua (Req 71.3).
  const onGateVerified = () => {
    const purpose = gateRef.current;
    closeGate();
    if (purpose === 'replace') {
      setTokenInput('');
      setReplacing(true);
    } else if (purpose === 'delete') {
      void deletePat();
    }
  };

  const cancelReplace = () => {
    setReplacing(false);
    setTokenInput('');
  };

  return (
    <Card style={{ marginTop: 0 }}>
      <Txt variant="title">{t('conf.title')}</Txt>

      {statusText !== '' ? <Txt variant="sub">{statusText}</Txt> : null}

      {/* Cara membuat PAT hanya tampil saat belum ada PAT tersimpan (Req 79.1). */}
      {ready && lockState === 'missing' ? <Txt variant="small">{t('conf.howTo')}</Txt> : null}

      {showInput ? (
        <View style={{ gap: 12 }}>
          {replacing ? <Txt variant="small">{t('conf.replaceHint')}</Txt> : null}
          <Input
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder={t('conf.token')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={!tokenBusy}
            accessibilityLabel={t('conf.token')}
          />
          <Txt variant="small">{t('conf.testedFirst')}</Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              label={t('conf.saveLock')}
              onPress={onSave}
              disabled={tokenBusy}
              loading={tokenBusy}
            />
            {replacing ? (
              <Button
                style={{ flex: 1 }}
                variant="secondary"
                label={t('conf.cancel')}
                accessibilityLabel={t('conf.cancelReplace')}
                onPress={cancelReplace}
                disabled={tokenBusy}
              />
            ) : null}
          </View>
        </View>
      ) : null}

      {ready && !showInput ? (
        <View style={{ gap: 12 }}>
          {lockState === 'expired' ? <ErrorText text={t('conf.expired')} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="lock-closed-outline" size={16} color={c.ink3} />
            <Txt variant="mono" accessibilityLabel={t('conf.hintA11y')}>
              {hint}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              label={t('conf.replace')}
              onPress={() => openGate('replace')}
              disabled={tokenBusy}
            />
            <Button
              style={{ flex: 1 }}
              variant="danger"
              label={t('conf.delete')}
              onPress={() => openGate('delete')}
              disabled={tokenBusy}
            />
          </View>
        </View>
      ) : null}

      <Divider />

      <Button
        variant="secondary"
        icon="pulse-outline"
        label={t('conf.test')}
        onPress={onTest}
        disabled={testing}
        loading={testing}
      />

      <PatGateModal
        visible={gate !== null}
        personalNumber={pn}
        purpose={gate ?? 'replace'}
        target="confluence"
        requireOtp={false}
        onVerified={onGateVerified}
        onCancel={closeGate}
      />
    </Card>
  );
}
