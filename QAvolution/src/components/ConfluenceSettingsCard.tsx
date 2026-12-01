import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
import { useStore } from '../store/StoreProvider';
import { confluenceClient, CONFLUENCE_MESSAGES } from '../services/confluence';
import { resolveAuth } from '../services/confluencePublish';
import { confluenceCredentials } from '../utils/confluenceCredentials';
import { parseConfluenceFolderUrl } from '../utils/confluenceFolderUrl';

export type ConfluenceSettingsCardProps = {
  session: { personalNumber: string; tokenId: string } | null;
};

type Status = 'untested' | 'sso_ok' | 'sso_rejected' | 'token';

const STATUS_TEXT: Record<Status, string> = {
  untested: 'Belum diuji',
  sso_ok: 'Terhubung via BRIAM',
  sso_rejected: 'SSO ditolak',
  token: 'Token cadangan tersimpan',
};

const LINK_PLACEHOLDER = 'https://confluence.bri.co.id/spaces/MOA/pages/2230651492/...';

/** Kartu "Integrasi Confluence": tes koneksi (sesi BRIAM, lalu token cadangan) dan pengelolaan token. */
export default function ConfluenceSettingsCard({ session }: ConfluenceSettingsCardProps) {
  const { state } = useStore();
  const pn = session ? session.personalNumber : '';
  const lastLink =
    state.activeProductId !== null ? state.lastFolderUrlByProduct[state.activeProductId] ?? '' : '';

  const [link, setLink] = useState<string>(lastLink);
  const edited = useRef(false);
  const [status, setStatus] = useState<Status>('untested');
  const [hasToken, setHasToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testOk, setTestOk] = useState(false);
  const [patOpen, setPatOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenMessage, setTokenMessage] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);

  // Isi awal dari link terakhir produk aktif, selama pengguna belum mengubahnya.
  useEffect(() => {
    if (!edited.current) setLink(lastLink);
  }, [lastLink]);

  // Cek ada tidaknya token tersimpan (nilainya tidak pernah dimuat ke input).
  useEffect(() => {
    let active = true;
    if (pn === '') {
      setHasToken(false);
      return;
    }
    confluenceCredentials
      .load(pn)
      .then((c) => {
        if (active) setHasToken(c !== null);
      })
      .catch(() => {
        if (active) setHasToken(false);
      });
    return () => {
      active = false;
    };
  }, [pn]);

  const shownStatus: Status = status === 'untested' && hasToken ? 'token' : status;

  const onTest = async () => {
    if (testing) return;
    setTestMessage(null);
    const parsed = parseConfluenceFolderUrl(link);
    if (!parsed.ok) {
      setTestOk(false);
      setTestMessage(parsed.message);
      return;
    }
    setTesting(true);
    try {
      const r = await resolveAuth(
        confluenceClient,
        parsed.link.baseUrl,
        session ? { tokenId: session.tokenId } : null,
        () => confluenceCredentials.load(pn),
      );
      if (r.ok) {
        setStatus(r.auth.kind === 'sso' ? 'sso_ok' : 'token');
        setTestOk(true);
        setTestMessage(CONFLUENCE_MESSAGES.connectedAs(r.displayName));
      } else {
        if (r.reason === 'sso_rejected') setStatus('sso_rejected');
        setTestOk(false);
        setTestMessage(r.message);
      }
    } catch {
      setTestOk(false);
      setTestMessage(CONFLUENCE_MESSAGES.network);
    } finally {
      setTesting(false);
    }
  };

  const onSave = async () => {
    if (tokenBusy) return;
    setTokenBusy(true);
    try {
      const r = await confluenceCredentials.save(pn, { token: tokenInput });
      if (r.ok) {
        setTokenInput('');
        setHasToken(true);
        setTokenMessage('Token Confluence tersimpan');
      } else {
        setTokenMessage(r.message);
      }
    } finally {
      setTokenBusy(false);
    }
  };

  const onClear = async () => {
    if (tokenBusy) return;
    setTokenBusy(true);
    try {
      await confluenceCredentials.clear(pn);
      setTokenInput('');
      setHasToken(false);
      setTokenMessage('Token Confluence dihapus');
    } finally {
      setTokenBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="link-outline" size={18} color={colors.accent2} />
        <Text style={styles.title}>Integrasi Confluence</Text>
      </View>

      <Text style={styles.statusText}>{STATUS_TEXT[shownStatus]}</Text>

      <Text style={styles.label}>Link folder Confluence</Text>
      <TextInput
        value={link}
        onChangeText={(t) => {
          edited.current = true;
          setLink(t);
        }}
        placeholder={LINK_PLACEHOLDER}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={styles.input}
        accessibilityLabel="Link folder Confluence"
      />

      <Pressable
        onPress={onTest}
        disabled={testing}
        accessibilityRole="button"
        accessibilityLabel="Tes koneksi"
        style={({ pressed }) => [styles.primaryBtn, (pressed || testing) && styles.pressed]}
      >
        {testing ? (
          <ActivityIndicator size="small" color={colors.accent2} />
        ) : (
          <Ionicons name="pulse-outline" size={18} color={colors.accent2} />
        )}
        <Text style={styles.primaryText}>Tes koneksi</Text>
      </Pressable>
      {testMessage !== null ? (
        <Text style={[styles.message, { color: testOk ? colors.accent2 : colors.danger }]}>{testMessage}</Text>
      ) : null}

      <Pressable
        onPress={() => setPatOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: patOpen }}
        style={styles.collapseHeader}
      >
        <Text style={styles.collapseText}>Gunakan Personal Access Token (cadangan)</Text>
        <Ionicons name={patOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </Pressable>

      {patOpen ? (
        <View style={styles.patBody}>
          <TextInput
            value={tokenInput}
            onChangeText={setTokenInput}
            placeholder="Personal Access Token"
            placeholderTextColor={colors.muted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
            accessibilityLabel="Personal Access Token"
          />
          <View style={styles.btnRow}>
            <Pressable
              onPress={onSave}
              disabled={tokenBusy}
              accessibilityRole="button"
              accessibilityLabel="Simpan"
              style={({ pressed }) => [styles.primaryBtn, styles.flex, (pressed || tokenBusy) && styles.pressed]}
            >
              <Text style={styles.primaryText}>Simpan</Text>
            </Pressable>
            <Pressable
              onPress={onClear}
              disabled={tokenBusy}
              accessibilityRole="button"
              accessibilityLabel="Hapus"
              style={({ pressed }) => [styles.dangerBtn, styles.flex, (pressed || tokenBusy) && styles.pressed]}
            >
              <Text style={styles.dangerText}>Hapus</Text>
            </Pressable>
          </View>
          {tokenMessage !== null ? <Text style={styles.message}>{tokenMessage}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    marginTop: 16,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700' },
  statusText: { color: colors.muted, fontSize: 13, marginTop: 6, marginBottom: 14 },
  label: { color: colors.muted, fontSize: 12, marginBottom: 6 },
  input: {
    backgroundColor: colors.inputBg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.text,
    fontSize: 14,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.accent,
    backgroundColor: 'rgba(34,211,238,0.12)',
  },
  primaryText: { color: colors.accent2, fontWeight: '700', fontSize: 14 },
  dangerBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.55)',
    backgroundColor: 'rgba(255,107,107,0.12)',
  },
  dangerText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.7 },
  flex: { flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10 },
  message: { color: colors.text, fontSize: 13, marginTop: 10 },
  collapseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingVertical: 6,
  },
  collapseText: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  patBody: { marginTop: 8 },
});
