// src/components/project/RecentActivityList.tsx
// Phase 13 Part 2 (Requirement 85.7): Recent Activity di Detail Project (project In Progress). Paling banyak 3 TC yang
// terakhir diubah: "TC NN - judul", "waktu relatif • nama", status, dan chevron. Menekan baris membuka Continue Testing
// dengan TC itu terbuka (onOpen). Kosong: "Belum ada aktivitas".

import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { formatPageDate } from '../../utils/confluenceBody';
import { relativeTimeParts, type RecentActivityItem } from '../../utils/recentActivity';
import ResultChip from '../ResultChip';
import { formatTcLabel } from '../tcDropdownModel';
import { Card, SectionLabel, Txt } from '../ui';

export type RecentActivityListProps = {
  items: readonly RecentActivityItem[];
  now: Date;
  onOpen: (tcId: string) => void;
};

const useStyles = makeStyles((c) => ({
  card: { padding: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: c.line },
  pressed: { backgroundColor: c.surface2 },
  text: { flex: 1, gap: 2 },
  empty: { padding: 14 },
}));

export default function RecentActivityList({ items, now, onOpen }: RecentActivityListProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();

  const timeText = (iso: string): string => {
    const parts = relativeTimeParts(iso, now);
    if (parts === null) return '';
    switch (parts.kind) {
      case 'now':
        return t('pd.time.now');
      case 'min':
        return t('pd.time.min', { n: parts.n });
      case 'hour':
        return t('pd.time.hour', { n: parts.n });
      case 'day':
        return t('pd.time.day', { n: parts.n });
      default:
        return formatPageDate(iso);
    }
  };

  return (
    <View>
      <SectionLabel text={t('pd.activity.title')} />
      <Card style={s.card}>
        {items.length === 0 ? (
          <Txt variant="sub" style={s.empty}>
            {t('pd.activity.empty')}
          </Txt>
        ) : (
          items.slice(0, 3).map((item, index) => {
            const label = formatTcLabel(item.no, item.name);
            const who = item.by ? (item.by.name && item.by.name.trim() !== '' ? item.by.name : item.by.pn) : null;
            const time = timeText(item.at);
            const meta = who ? t('pd.activity.by', { time, name: who }) : time;
            return (
              <Pressable
                key={item.tcId}
                onPress={() => onOpen(item.tcId)}
                accessibilityRole="button"
                accessibilityLabel={`${label}. ${meta}`}
                style={({ pressed }) => [s.row, index > 0 ? s.divider : null, pressed ? s.pressed : null]}
              >
                <View style={s.text}>
                  <Txt variant="rowTitle" numberOfLines={2}>
                    {label}
                  </Txt>
                  <Txt variant="sub" numberOfLines={1}>
                    {meta}
                  </Txt>
                </View>
                <ResultChip result={item.result} readOnly />
                <Ionicons name="chevron-forward" size={18} color={c.ink3} />
              </Pressable>
            );
          })
        )}
      </Card>
    </View>
  );
}
