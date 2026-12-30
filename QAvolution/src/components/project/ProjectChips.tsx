// src/components/project/ProjectChips.tsx
// Phase 13 Part 2 (Requirement 83.1): baris chip ringkas Detail Project. Chip "Jira KEY" selalu tampil, chip
// "Set KEY" hanya bila baris Test Set berlaku (bukan project tertaut), dan chip Collaborators (ikon, jumlah, dan kode
// share untuk Pembuat) hanya bila project punya SC Page. Setiap chip membuka bottom sheet-nya. "–" bila data kosong.

import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { radius } from '../../theme/palette';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { Txt } from '../ui';

export type ProjectChipsProps = {
  /** Key Jira Task project (bukan key Jira Test per TC). */
  taskKey: string | null;
  onJira: () => void;
  /** null = chip Set tidak dirender. */
  testSet: { key: string | null } | null;
  onSet: () => void;
  /** null = chip Collaborators tidak dirender. `code` hanya untuk Pembuat. */
  collab: { count: number; code: string | null } | null;
  onCollab: () => void;
};

const useStyles = makeStyles((c) => ({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.xl * 2,
    backgroundColor: c.surface,
  },
  pressed: { backgroundColor: c.surface2 },
}));

function Chip({ a11y, onPress, children }: { a11y: string; onPress: () => void; children: React.ReactNode }) {
  const s = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      style={({ pressed }) => [s.chip, pressed ? s.pressed : null]}
    >
      {children}
    </Pressable>
  );
}

export default function ProjectChips({ taskKey, onJira, testSet, onSet, collab, onCollab }: ProjectChipsProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const empty = t('pd.chip.empty');
  const keyText = (key: string | null | undefined) => (key && key.trim() !== '' ? key.trim() : empty);
  const jira = keyText(taskKey);
  const set = testSet ? keyText(testSet.key) : empty;
  return (
    <View style={s.wrap}>
      <Chip a11y={t('pd.chip.jira.a11y', { key: jira })} onPress={onJira}>
        <Txt variant="body">{t('pd.chip.jira')}</Txt>
        <Txt variant="mono" color={c.brand} style={{ fontWeight: '700' }}>
          {jira}
        </Txt>
      </Chip>
      {testSet ? (
        <Chip a11y={t('pd.chip.set.a11y', { key: set })} onPress={onSet}>
          <Txt variant="body">{t('pd.chip.set')}</Txt>
          <Txt variant="mono" color={c.brand} style={{ fontWeight: '700' }}>
            {set}
          </Txt>
        </Chip>
      ) : null}
      {collab ? (
        <Chip a11y={t('pd.chip.collab.a11y', { n: collab.count })} onPress={onCollab}>
          <Ionicons name="people" size={18} color={c.brand} />
          <Txt variant="body">{String(collab.count)}</Txt>
          {collab.code ? (
            <Txt variant="mono" color={c.brand} style={{ fontWeight: '700' }}>
              {collab.code}
            </Txt>
          ) : null}
        </Chip>
      ) : null}
    </View>
  );
}
