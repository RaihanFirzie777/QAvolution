import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../constants/theme';

export type MainTab = 'dashboard' | 'workspace' | 'history' | 'profil';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export const MAIN_TABS: { key: MainTab; label: string; icon: IconName }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'grid-outline' },
  { key: 'workspace', label: 'Workspace', icon: 'folder-open-outline' },
  { key: 'history', label: 'History', icon: 'time-outline' },
  { key: 'profil', label: 'Profil', icon: 'person-circle-outline' },
];

type Props = { active: MainTab; onChange: (tab: MainTab) => void };

export default function MainTabBar({ active, onChange }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}
      accessibilityRole="tablist"
    >
      {MAIN_TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            style={styles.tab}
            onPress={() => onChange(t.key)}
            accessibilityRole="tab"
            accessibilityLabel={t.label}
            accessibilityState={{ selected: on }}
          >
            <Ionicons name={t.icon} size={22} color={on ? colors.accent2 : colors.muted} />
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
              {t.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(6,19,48,0.85)',
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  labelOn: { color: colors.accent2 },
});
