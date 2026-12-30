// src/components/project/TestCasesCard.tsx
// Phase 13 Part 2 (Requirement 85.8): kartu Test Cases di Detail Project (project Completed). Header lipat
// "Test Cases (dinilai/total)" (terbuka bawaan), 4 TC teratas dengan status, lalu tombol "View all test results".
// Menekan TC membuka Continue Testing read-only dengan TC itu terbuka; tombol membuka daftar lengkap.

import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { RunResult } from '../../types/scenario';
import ResultChip from '../ResultChip';
import { formatTcLabel } from '../tcDropdownModel';
import { Button, Card, Txt } from '../ui';

export const TEST_CASES_PREVIEW = 4;

export type TestCaseRow = { tcId: string; no: number; name: string; result: RunResult | null };

export type TestCasesCardProps = {
  rows: readonly TestCaseRow[];
  done: number;
  total: number;
  onOpen: (tcId: string) => void;
  onViewAll: () => void;
};

const useStyles = makeStyles((c) => ({
  card: { padding: 0, gap: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingHorizontal: 16 },
  body: { borderTopWidth: 1, borderTopColor: c.line, paddingHorizontal: 16, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: c.line },
  pressed: { backgroundColor: c.surface2 },
  viewAll: { marginTop: 10 },
}));

export default function TestCasesCard({ rows, done, total, onOpen, onViewAll }: TestCasesCardProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [expanded, setExpanded] = useState(true);

  return (
    <Card style={s.card}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={t('pd.tests.toggleA11y')}
        accessibilityState={{ expanded }}
        style={s.header}
      >
        <Txt variant="title" style={{ flex: 1 }}>
          {t('pd.tests.title', { done, total })}
        </Txt>
        <Ionicons name={expanded ? 'caret-up' : 'caret-down'} size={14} color={c.ink} />
      </Pressable>
      {expanded ? (
        <View style={s.body}>
          {rows.slice(0, TEST_CASES_PREVIEW).map((row, index) => (
            <Pressable
              key={row.tcId}
              onPress={() => onOpen(row.tcId)}
              accessibilityRole="button"
              style={({ pressed }) => [s.row, index > 0 ? s.divider : null, pressed ? s.pressed : null]}
            >
              <Txt variant="body" numberOfLines={1} style={{ flex: 1 }}>
                {formatTcLabel(row.no, row.name)}
              </Txt>
              <ResultChip result={row.result} readOnly />
            </Pressable>
          ))}
          <Button variant="secondary" label={t('pd.tests.viewAll')} onPress={onViewAll} style={s.viewAll} />
        </View>
      ) : null}
    </Card>
  );
}
