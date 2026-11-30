import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

export type Section = 'akun' | 'produk' | 'scenario' | 'log';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TABS: { key: Section; label: string; icon: IconName }[] = [
  { key: 'akun', label: 'Akun', icon: 'person-outline' },
  { key: 'produk', label: 'Produk', icon: 'apps-outline' },
  { key: 'scenario', label: 'Scenario', icon: 'list-outline' },
  { key: 'log', label: 'Log Automation', icon: 'document-text-outline' },
];

type Props = { active: Section; onChange: (s: Section) => void };

export default function TabBar({ active, onChange }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable key={t.key} style={styles.tab} onPress={() => onChange(t.key)} accessibilityRole="button">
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
