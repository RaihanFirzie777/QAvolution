// src/components/ScenarioTcDropdown.tsx
// Phase 8 task 22.1: dropdown test case (tertutup bawaan) untuk editor dan review.
// Header: "TC 01 - judul" + caret kecil berputar. Detail (children) hanya tampil saat terbuka. Setelah layar Review
// dihapus (Phase 13 Draft Redesign) hanya dipakai editor Draft.
import React from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import type { ScenarioTestCase } from '../types/scenario';
import { formatScenarioTcTitle } from '../utils/scenarioTcTitle';
import JiraTestRow from './JiraTestRow';
import { Txt } from './ui';

type Props = {
  order: number;
  name: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
};

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  // Phase 13 Draft Redesign (Requirement 93.1): kartu lebih lega dengan caret kecil.
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 16, minHeight: 56 },
  detail: { borderTopColor: c.line, borderTopWidth: 1, padding: 16, gap: 12 },
}));

function Row({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="label">{label}</Txt>
      <Txt variant="body" color={c.ink}>
        {value}
      </Txt>
    </View>
  );
}

/** Isi detail baku: function, test data, steps, expected result, jenis scenario. */
export function ScenarioTcFields({ tc, jiraTestKey }: { tc: ScenarioTestCase; jiraTestKey?: string | null }) {
  const { t } = useI18n();
  const { c } = useTheme();
  return (
    <>
      <JiraTestRow jiraTestKey={jiraTestKey} style={{ marginBottom: 0 }} />
      <Row label={t('sc.lbl.function')} value={tc.functionName} />
      <Row label={t('sc.lbl.testData')} value={tc.testData.trim() === '' ? t('common.none') : tc.testData} />
      <View style={{ gap: 2 }}>
        <Txt variant="label">{t('sc.lbl.steps')}</Txt>
        {tc.steps.map((st, i) => (
          <Txt key={i} variant="body" color={c.ink}>
            {i + 1}. {st}
          </Txt>
        ))}
      </View>
      <Row label={t('sc.lbl.expected')} value={tc.expectedResult} />
      {tc.scenarioType ? <Row label={t('sc.lbl.type')} value={tc.scenarioType} /> : null}
    </>
  );
}

export default function ScenarioTcDropdown({ order, name, expanded, onToggle, children }: Props) {
  const { c } = useTheme();
  const { t } = useI18n();
  const s = useStyles();
  const title = formatScenarioTcTitle(order, name);

  return (
    <View style={s.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={t('sc.tc.toggleA11y', { title })}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <Txt variant="rowTitle" style={{ flex: 1, flexShrink: 1 }}>
          {title}
        </Txt>
        <Ionicons
          name="caret-down"
          size={14}
          color={c.ink3}
          style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
        />
      </Pressable>
      {expanded ? <View style={s.detail}>{children}</View> : null}
    </View>
  );
}
