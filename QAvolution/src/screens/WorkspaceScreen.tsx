// src/screens/WorkspaceScreen.tsx
// Workspace tab of the Main Menu (Req 5): header "Workspace Aktif: <product>",
// the three-module list and a drill-down into one module with a back action.
// MainTabNavigator owns the gradient background, header and tab bar.

import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { useStore } from '../store/StoreProvider';
import { colors } from '../constants/theme';
import RequirementAnalyzer from './workspace/RequirementAnalyzer';
import TestCaseStudio from './workspace/TestCaseStudio';
import EvidenceReporting from './workspace/EvidenceReporting';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export type WorkspaceModule = 'requirements' | 'testCases' | 'evidence';

export type WorkspaceScreenProps = {
  /** Switches the Main Menu to the Dashboard tab (Req 5.5). */
  onOpenDashboard: () => void;
};

const MODULES: {
  id: WorkspaceModule;
  title: string;
  description: string;
  icon: IconName;
  color: string;
}[] = [
  {
    id: 'requirements',
    title: '1. Requirement Analyzer',
    description: 'Lihat requirement, status, prioritas dan cakupan test case.',
    icon: 'document-text-outline',
    color: colors.accent,
  },
  {
    id: 'testCases',
    title: '2. Test Case Studio',
    description: 'Susun test case dengan langkah dan hasil yang diharapkan.',
    icon: 'create-outline',
    color: colors.accent2,
  },
  {
    id: 'evidence',
    title: '3. Evidence & Reporting',
    description: 'Catat hasil eksekusi dan lihat ringkasan Pass, Fail, Blocked.',
    icon: 'checkmark-done-outline',
    color: '#4ADE80',
  },
];

export default function WorkspaceScreen({ onOpenDashboard }: WorkspaceScreenProps) {
  const { state } = useStore();
  // The open module is remembered together with the product it was opened for,
  // so a change of Active_Product falls back to the module list (Req 5.6).
  const [selection, setSelection] = useState<{ productId: string; module: WorkspaceModule } | null>(
    null,
  );

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );

  if (!activeProduct) {
    return (
      <View style={[styles.fill, styles.emptyWrap]}>
        <View style={[styles.card, styles.prompt]}>
          <View style={styles.iconCircle}>
            <Ionicons name="briefcase-outline" size={28} color={colors.accent2} />
          </View>
          <Text style={styles.promptText}>Pilih produk di Dashboard terlebih dahulu</Text>
          <Pressable
            onPress={onOpenDashboard}
            style={({ pressed }) => [styles.primaryButton, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
          >
            <Ionicons name="grid-outline" size={18} color={colors.bg1} />
            <Text style={styles.primaryButtonText}>Buka Dashboard</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const openModule =
    selection && selection.productId === activeProduct.id
      ? MODULES.find((m) => m.id === selection.module)
      : undefined;

  const header = (
    <View style={styles.header}>
      <Ionicons name="folder-open-outline" size={20} color={colors.accent2} />
      <Text style={styles.headerText} numberOfLines={1}>
        Workspace Aktif: {activeProduct.name}
      </Text>
    </View>
  );

  if (openModule) {
    return (
      <View style={styles.fill}>
        <View style={styles.moduleBar}>
          <Pressable
            onPress={() => setSelection(null)}
            style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Kembali ke daftar modul"
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
            <Text style={styles.backText}>Kembali</Text>
          </Pressable>
          <View style={styles.moduleBarTitle}>
            <Text style={styles.moduleBarProduct} numberOfLines={1}>
              Workspace Aktif: {activeProduct.name}
            </Text>
            <Text style={styles.moduleBarName} numberOfLines={1}>
              {openModule.title}
            </Text>
          </View>
        </View>
        <View style={styles.fill} key={`${activeProduct.id}-${openModule.id}`}>
          {openModule.id === 'requirements' && (
            <RequirementAnalyzer productId={activeProduct.id} />
          )}
          {openModule.id === 'testCases' && <TestCaseStudio productId={activeProduct.id} />}
          {openModule.id === 'evidence' && <EvidenceReporting productId={activeProduct.id} />}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {header}
        <Text style={styles.sectionHint}>Pilih modul untuk mulai bekerja.</Text>
        {MODULES.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => setSelection({ productId: activeProduct.id, module: m.id })}
            style={({ pressed }) => [styles.card, styles.moduleCard, { opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={m.title}
          >
            <View style={[styles.moduleIcon, { backgroundColor: `${m.color}26` }]}>
              <Ionicons name={m.icon} size={24} color={m.color} />
            </View>
            <View style={styles.fill}>
              <Text style={styles.moduleTitle}>{m.title}</Text>
              <Text style={styles.moduleDesc}>{m.description}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.muted} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 24, paddingTop: 16, paddingBottom: 32 },
  emptyWrap: { padding: 24, justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  headerText: { color: colors.text, fontSize: 20, fontWeight: '800', flexShrink: 1 },
  sectionHint: { color: colors.muted, fontSize: 13, marginBottom: 16 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
  },
  moduleCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  moduleIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moduleTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  moduleDesc: { color: colors.muted, fontSize: 13, marginTop: 4 },
  moduleBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardBorder,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.inputBg,
  },
  backText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  moduleBarTitle: { flex: 1 },
  moduleBarProduct: { color: colors.muted, fontSize: 12 },
  moduleBarName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  prompt: { alignItems: 'center' },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(34,211,238,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  promptText: { color: colors.text, fontSize: 16, fontWeight: '600', textAlign: 'center' },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: colors.accent2,
  },
  primaryButtonText: { color: colors.bg1, fontSize: 15, fontWeight: '700' },
});
