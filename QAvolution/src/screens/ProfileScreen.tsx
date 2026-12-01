import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../constants/theme';
import { Session } from '../utils/tokenStorage';
import { fetchDisplayName } from '../services/profile';
import ConfluenceSettingsCard from '../components/ConfluenceSettingsCard';

export type ProfileScreenProps = {
  session: Session;
  onLogout: () => void;
};

/** Waktu login dalam format tanggal & jam Indonesia; nilai mentah bila tidak valid. */
function formatLoginAt(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID');
}

/** Inisial dari maksimal dua kata pertama nama; null bila tidak ada nama. */
function initialsOf(name: string | null): string | null {
  if (!name) return null;
  const letters = name
    .split(/\s+/)
    .filter((w) => w !== '')
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return letters !== '' ? letters : null;
}

/** Teks identitas sesuai Req 10.1 / 10.2. */
function identityLine(personalNumber: string, name: string | null): string {
  return name ? `PN: ${personalNumber} - ${name}` : `PN: ${personalNumber}`;
}

export default function ProfileScreen({ session, onLogout }: ProfileScreenProps) {
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDisplayName(null);
    // fetchDisplayName tidak pernah melempar dan tidak me-log token.
    fetchDisplayName(session.tokenId)
      .then((name) => {
        if (active) setDisplayName(name);
      })
      .catch(() => {
        if (active) setDisplayName(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session.tokenId]);

  const initials = initialsOf(displayName);

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.sectionTitle}>Profil & Akun</Text>

      <View style={styles.card}>
        <View style={styles.avatarRing}>
          <View style={styles.avatar}>
            {initials ? (
              <Text style={styles.avatarText}>{initials}</Text>
            ) : (
              <Ionicons name="person" size={34} color={colors.accent2} />
            )}
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.accent2} />
            <Text style={styles.loadingText}>Memuat nama pengguna...</Text>
          </View>
        ) : (
          <Text style={styles.nameText}>{displayName ?? 'Pengguna BRIAM'}</Text>
        )}

        <View style={styles.identityPill}>
          <Ionicons name="id-card-outline" size={16} color={colors.accent2} />
          <Text style={styles.identityText}>{identityLine(session.personalNumber, displayName)}</Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <Ionicons name="time-outline" size={18} color={colors.accent2} />
          </View>
          <View style={styles.infoBody}>
            <Text style={styles.infoLabel}>Waktu Login</Text>
            <Text style={styles.infoValue}>{formatLoginAt(session.loginAt)}</Text>
          </View>
        </View>

        <View style={styles.infoRow}>
          <View style={styles.infoIcon}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent2} />
          </View>
          <View style={styles.infoBody}>
            <Text style={styles.infoLabel}>Status Sesi</Text>
            <Text style={styles.infoValue}>Aktif (BRIAM)</Text>
          </View>
        </View>

        <Pressable
          onPress={onLogout}
          accessibilityRole="button"
          accessibilityLabel="Keluar"
          style={({ pressed }) => [styles.logout, pressed && styles.logoutPressed]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          <Text style={styles.logoutText}>Keluar</Text>
        </Pressable>
      </View>

      <ConfluenceSettingsCard session={session} />
    </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 24, paddingTop: 16, paddingBottom: 32 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 12 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
  },
  avatarRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(34,211,238,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: 1 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 28 },
  loadingText: { color: colors.muted, fontSize: 14 },
  nameText: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center', minHeight: 28 },
  identityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.inputBg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  identityText: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1 },
  divider: { alignSelf: 'stretch', height: 1, backgroundColor: colors.cardBorder, marginVertical: 18 },
  infoRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', marginBottom: 14 },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  infoBody: { flex: 1 },
  infoLabel: { color: colors.muted, fontSize: 12 },
  infoValue: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 2 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'stretch',
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.55)',
    backgroundColor: 'rgba(255,107,107,0.12)',
  },
  logoutPressed: { opacity: 0.7 },
  logoutText: { color: colors.danger, fontWeight: '700', fontSize: 15 },
});
