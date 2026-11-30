import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';
import { PRODUCT_APPS } from '../config';
import { Session } from '../services/storage';
import { openProductApp } from '../services/openApp';
import TabBar, { Section } from '../components/TabBar';
import AppCard from '../components/AppCard';

type Props = { session: Session; onLogout: () => void };

function formatLogin(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleString('id-ID');
}

export default function DashboardScreen({ session, onLogout }: Props) {
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<Section>('produk');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = useRef(false);

  const handleOpen = async (id: string) => {
    if (busy.current) return;
    const app = PRODUCT_APPS.find((a) => a.id === id);
    if (!app) return;
    busy.current = true;
    setOpeningId(id);
    setMessage(null);
    try {
      const res = await openProductApp(app);
      if (!res.ok) setMessage(res.message);
    } finally {
      busy.current = false;
      setOpeningId(null);
    }
  };

  const placeholder = (icon: React.ComponentProps<typeof Ionicons>['name'], title: string) => (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={28} color={colors.accent2} />
      </View>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardText}>Segera hadir</Text>
    </View>
  );

  return (
    <LinearGradient colors={[colors.bg1, colors.bg2, colors.bg3]} style={styles.fill}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.title}>
          QA<Text style={{ color: colors.accent2 }}>volution</Text>
        </Text>
        <Text style={styles.greeting}>Halo, {session.personalNumber}</Text>
      </View>

      <ScrollView style={styles.fill} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {section === 'akun' && (
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Ionicons name="person" size={28} color={colors.accent2} />
            </View>
            <Text style={styles.cardTitle}>Akun</Text>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Personal Number</Text>
              <Text style={styles.rowValue}>{session.personalNumber}</Text>
            </View>
            <View style={styles.row}>
              <Text style={styles.rowLabel}>Waktu Login</Text>
              <Text style={styles.rowValue}>{formatLogin(session.loginAt)}</Text>
            </View>
            <Pressable onPress={onLogout} style={styles.logout}>
              <Ionicons name="log-out-outline" size={18} color={colors.text} />
              <Text style={styles.logoutText}>Keluar</Text>
            </Pressable>
          </View>
        )}

        {section === 'produk' && (
          <>
            <Text style={styles.sectionTitle}>Produk</Text>
            {PRODUCT_APPS.map((app) => (
              <AppCard
                key={app.id}
                name={app.name}
                subtitle="Buka aplikasi / Play Store"
                loading={openingId === app.id}
                onPress={() => handleOpen(app.id)}
              />
            ))}
            {message && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={colors.danger} />
                <Text style={styles.errorText}>{message}</Text>
              </View>
            )}
          </>
        )}

        {section === 'scenario' && placeholder('list-outline', 'Scenario')}
        {section === 'log' && placeholder('document-text-outline', 'Log Automation')}
      </ScrollView>

      <TabBar active={section} onChange={setSection} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingHorizontal: 24, paddingBottom: 8 },
  title: { fontSize: 28, fontWeight: '800', color: colors.text, letterSpacing: 0.5 },
  greeting: { color: colors.muted, fontSize: 14, marginTop: 2 },
  content: { padding: 24, paddingTop: 16 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 12 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 22,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cardTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  cardText: { color: colors.muted, fontSize: 14, marginTop: 6 },
  row: { width: '100%', marginTop: 16 },
  rowLabel: { color: colors.muted, fontSize: 12 },
  rowValue: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 2 },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 24,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  logoutText: { color: colors.text, fontWeight: '700' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 10,
    padding: 10,
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
});
