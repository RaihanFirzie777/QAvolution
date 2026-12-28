// Phase 12 Enhancement 2 (task 67.6): Daftar_Saran key Jira Task di bawah input key pada sheet filter Defect Tracker
// (Requirement 67.11, 67.12). Komponen presentasional tanpa state: menampilkan paling banyak SUGGEST_LIMIT saran
// (key mono + judul satu baris), dan mengetuk satu baris memanggil onPick(key). items kosong: tidak merender apa pun.
import React from 'react';
import { Pressable, View } from 'react-native';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/palette';
import { SUGGEST_LIMIT, type TaskKeySuggestion } from '../../utils/taskKeySuggest';
import { Txt } from '../ui';

export type TaskKeySuggestionsProps = {
  items: readonly TaskKeySuggestion[];
  onPick: (key: string) => void;
};

const useStyles = makeStyles((c) => ({
  wrap: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  label: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  row: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 6,
    justifyContent: 'center',
    gap: 2,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: c.line },
  rowPressed: { backgroundColor: c.surface2 },
}));

export default function TaskKeySuggestions({ items, onPick }: TaskKeySuggestionsProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  if (items.length === 0) return null;
  return (
    <View style={s.wrap}>
      <Txt variant="small" style={s.label}>
        {t('defect.filter.taskKey.suggest')}
      </Txt>
      {items.slice(0, SUGGEST_LIMIT).map((item, index) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={t('defect.filter.taskKey.suggest.a11y', { key: item.key, title: item.title })}
          onPress={() => onPick(item.key)}
          style={({ pressed }) => [s.row, index > 0 ? s.rowDivider : null, pressed ? s.rowPressed : null]}
        >
          <Txt variant="mono" color={c.ink}>
            {item.key}
          </Txt>
          {item.title.trim() !== '' ? (
            <Txt variant="sub" numberOfLines={1}>
              {item.title}
            </Txt>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}
