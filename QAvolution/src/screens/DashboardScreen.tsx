// src/screens/DashboardScreen.tsx
// Dashboard tab of the Main Menu: Product_Picker, Quick_History and Sprint_Summary
// (Req 2, 3, 4). MainTabNavigator owns the gradient background, header and tab bar;
// this component renders only the scrollable content.

import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import AppCard from '../components/AppCard';
import { PRODUCT_APPS, SPRINT_WORKING_DAYS, type ProductApp } from '../constants/config';
import { openProductApp } from '../services/openApp';
import { setActiveProduct } from '../store/mutations';
import { quickHistory, sprintSummary } from '../store/selectors';
import { projectsForResume } from '../store/scenario';
import { computeSprintWindow, formatSprintDate } from '../utils/sprint';
import { useStore } from '../store/StoreProvider';
import type { Activity, ActivityType } from '../types/workspace';
import { colors } from '../constants/theme';
import type { ScenarioStep } from './scenario/ScenarioFlow';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

type Props = {
  /** Opens the new-project form for the given product (the active product). */
  onStartScenario?: (productId: string) => void;
  /** Opens a Draft project at `editor` or an Approved project at `run`. */
  onResumeScenario?: (projectId: string, step: ScenarioStep) => void;
};

const NO_ACTIVE_PRODUCT_MESSAGE = 'Pilih produk terlebih dahulu';

const ACTIVITY_ICONS: Record<ActivityType, IconName> = {
  'Requirement ditambahkan': 'document-text-outline',
  'Test case dibuat': 'create-outline',
  'Evidence dicatat': 'checkmark-done-outline',
};

/** Indonesian date-time, e.g. "5 Jan 2025 14.30". Falls back to the raw value. */
function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardScreen({ onStartScenario, onResumeScenario }: Props = {}) {
  const { state, dispatch } = useStore();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ productId: string; text: string } | null>(null);
  // True after "Buat Scenario Baru" was pressed with no active product. The next
  // product picked in the picker then opens the new-project form.
  const [pendingStart, setPendingStart] = useState(false);
  const busy = useRef(false);

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );
  const resumable = activeProduct ? projectsForResume(state, activeProduct.id) : [];

  const handleSelect = (id: string) => {
    dispatch((s) => setActiveProduct(s, id));
    if (pendingStart) {
      setPendingStart(false);
      onStartScenario?.(id);
    }
  };

  const handleStartScenario = () => {
    if (activeProduct) {
      onStartScenario?.(activeProduct.id);
      return;
    }
    setPendingStart(true);
  };

  const handleOpen = async (app: ProductApp) => {
    if (busy.current) return;
    busy.current = true;
    setOpeningId(app.id);
    setMessage(null);
    try {
      const res = await openProductApp(app);
      if (!res.ok) setMessage({ productId: app.id, text: res.message });
    } finally {
      busy.current = false;
      setOpeningId(null);
    }
  };

  return (
    <ScrollView
      style={styles.fill}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Product_Picker */}
      <Text style={styles.sectionTitle}>Pilih Produk</Text>
      <Text style={styles.sectionHint}>Ketuk produk untuk menjadikannya produk aktif.</Text>
      {PRODUCT_APPS.map((app) => {
        const selected = app.id === activeProduct?.id;
        return (
          <View
            key={app.id}
            style={[styles.productWrap, selected && styles.productWrapSelected]}
            accessibilityState={{ selected }}
          >
            <AppCard
              name={app.name}
              subtitle={selected ? 'Produk aktif' : 'Ketuk untuk memilih'}
              onPress={() => handleSelect(app.id)}
            />
            <View style={styles.productActions}>
              {selected ? (
                <View style={styles.badge}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.accent2} />
                  <Text style={styles.badgeText}>Dipilih</Text>
                </View>
              ) : (
                <View />
              )}
              <Pressable
                onPress={() => handleOpen(app)}
                disabled={openingId !== null}
                style={({ pressed }) => [
                  styles.openButton,
                  { opacity: pressed || openingId === app.id ? 0.7 : 1 },
                ]}
                accessibilityRole="button"
              >
                <Ionicons name="open-outline" size={16} color={colors.text} />
                <Text style={styles.openText}>
                  {openingId === app.id ? 'Membuka...' : 'Buka aplikasi'}
                </Text>
              </Pressable>
            </View>
            {message?.productId === app.id && (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={18} color={colors.danger} />
                <Text style={styles.errorText}>{message.text}</Text>
              </View>
            )}
          </View>
        );
      })}

      {/* Scenario_Testing */}
      <Text style={[styles.sectionTitle, styles.sectionSpacing]}>Scenario Testing</Text>
      <Pressable
        onPress={handleStartScenario}
        style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.8 : 1 }]}
        accessibilityRole="button"
      >
        <Ionicons name="add-circle-outline" size={18} color={colors.bg1} />
        <Text style={styles.primaryText}>Buat Scenario Baru</Text>
      </Pressable>
      {pendingStart && (
        <View style={styles.errorBox} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <Text style={styles.errorText}>{NO_ACTIVE_PRODUCT_MESSAGE}</Text>
        </View>
      )}
      {resumable.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, styles.sectionSpacing]}>Scenario Saya</Text>
          <View style={styles.card}>
            {resumable.map((project, index) => (
              <Pressable
                key={project.id}
                onPress={() =>
                  onResumeScenario?.(project.id, project.status === 'Approved' ? 'run' : 'editor')
                }
                style={({ pressed }) => [
                  styles.historyRow,
                  index < resumable.length - 1 && styles.historyDivider,
                  { opacity: pressed ? 0.7 : 1 },
                ]}
                accessibilityRole="button"
              >
                <View style={styles.fill}>
                  <Text style={styles.historyType}>{project.title}</Text>
                  <Text style={styles.historyDesc}>
                    {project.status === 'Approved'
                      ? 'Disetujui · lanjut ke run'
                      : 'Draft · lanjut ke edit'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            ))}
          </View>
        </>
      )}

      {activeProduct ? (
        <ActiveProductSections productId={activeProduct.id} productName={activeProduct.name} />
      ) : (
        <View style={[styles.card, styles.prompt]}>
          <View style={styles.iconCircle}>
            <Ionicons name="apps-outline" size={28} color={colors.accent2} />
          </View>
          <Text style={styles.cardTitle}>Belum ada produk aktif</Text>
          <Text style={styles.promptText}>
            Pilih produk di atas untuk melihat riwayat singkat dan ringkasan sprint.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

type SectionsProps = { productId: string; productName: string };

function ActiveProductSections({ productId, productName }: SectionsProps) {
  const { state } = useStore();

  // Recomputed on every render so the window and counts always reflect today (Req 4.5).
  const sprintWindow = computeSprintWindow(new Date());
  const counts = sprintSummary(state, productId, sprintWindow);
  const history: Activity[] = quickHistory(state, productId);

  const stats: { label: string; value: number; icon: IconName; color: string }[] = [
    { label: 'Requirement', value: counts.requirements, icon: 'document-text-outline', color: colors.accent },
    { label: 'Test Case', value: counts.testCases, icon: 'list-outline', color: colors.accent2 },
    { label: 'Pass', value: counts.passEvidence, icon: 'checkmark-circle-outline', color: '#4ADE80' },
    { label: 'Fail', value: counts.failEvidence, icon: 'close-circle-outline', color: colors.danger },
  ];

  return (
    <>
      {/* Sprint_Summary */}
      <Text style={[styles.sectionTitle, styles.sectionSpacing]}>Ringkasan Sprint</Text>
      <View style={styles.card}>
        <View style={styles.sprintHeader}>
          <Ionicons name="calendar-outline" size={18} color={colors.accent2} />
          <Text style={styles.sprintProduct}>{productName}</Text>
        </View>
        <Text style={styles.sprintRange}>
          {formatSprintDate(sprintWindow.startDate)} – {formatSprintDate(sprintWindow.endDate)}
        </Text>
        <Text style={styles.sprintNote}>
          {SPRINT_WORKING_DAYS} hari kerja (Senin–Jumat, di luar libur kantor)
        </Text>
        <View style={styles.statGrid}>
          {stats.map((s) => (
            <View key={s.label} style={styles.statTile}>
              <Ionicons name={s.icon} size={20} color={s.color} />
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Quick_History */}
      <Text style={[styles.sectionTitle, styles.sectionSpacing]}>Riwayat Terakhir</Text>
      <View style={styles.card}>
        {history.length === 0 ? (
          <Text style={styles.emptyText}>Belum ada aktivitas</Text>
        ) : (
          history.map((a, index) => (
            <View
              key={a.id}
              style={[styles.historyRow, index < history.length - 1 && styles.historyDivider]}
            >
              <View style={styles.historyIcon}>
                <Ionicons name={ACTIVITY_ICONS[a.type] ?? 'ellipse-outline'} size={18} color={colors.accent2} />
              </View>
              <View style={styles.fill}>
                <Text style={styles.historyType}>{a.type}</Text>
                <Text style={styles.historyDesc}>{a.description}</Text>
                <Text style={styles.historyTime}>{formatTimestamp(a.createdAt)}</Text>
              </View>
            </View>
          ))
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 24, paddingTop: 16, paddingBottom: 32 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginBottom: 4 },
  sectionHint: { color: colors.muted, fontSize: 13, marginBottom: 12 },
  sectionSpacing: { marginTop: 20, marginBottom: 12 },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.accent2,
    marginBottom: 10,
  },
  primaryText: { color: colors.bg1, fontSize: 15, fontWeight: '700' },
  productWrap: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 4,
    marginBottom: 10,
  },
  productWrapSelected: {
    borderColor: colors.accent2,
    backgroundColor: 'rgba(34,211,238,0.08)',
  },
  productActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: -4,
    marginBottom: 6,
  },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgeText: { color: colors.accent2, fontSize: 13, fontWeight: '700' },
  openButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
  },
  openText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,107,107,0.12)',
    borderRadius: 10,
    padding: 10,
    marginHorizontal: 4,
    marginBottom: 6,
  },
  errorText: { color: colors.danger, flex: 1, fontSize: 13 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
  },
  prompt: { alignItems: 'center', marginTop: 12 },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  cardTitle: { color: colors.text, fontSize: 18, fontWeight: '700' },
  promptText: { color: colors.muted, fontSize: 14, marginTop: 6, textAlign: 'center' },
  sprintHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sprintProduct: { color: colors.text, fontSize: 16, fontWeight: '700' },
  sprintRange: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 8 },
  sprintNote: { color: colors.muted, fontSize: 12, marginTop: 2 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  statTile: {
    flexGrow: 1,
    flexBasis: '45%',
    alignItems: 'flex-start',
    backgroundColor: colors.inputBg,
    borderRadius: 16,
    padding: 12,
  },
  statValue: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 6 },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 2 },
  emptyText: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  historyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 10 },
  historyDivider: { borderBottomWidth: 1, borderBottomColor: colors.cardBorder },
  historyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyType: { color: colors.text, fontSize: 14, fontWeight: '700' },
  historyDesc: { color: colors.muted, fontSize: 13, marginTop: 2 },
  historyTime: { color: colors.muted, fontSize: 11, marginTop: 4 },
});
