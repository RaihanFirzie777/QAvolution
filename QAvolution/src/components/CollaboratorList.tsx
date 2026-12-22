// src/components/CollaboratorList.tsx
// Phase 11 Part 2 task 21.1 (Requirement 13.2, 13.3): dropdown "Collaborator" di Detail project dan halaman testing.
// Header (tertutup bawaan) memuat jumlah collaborator; isi: nama, PN, peran, waktu bergabung, dan kapan terakhir
// mengubah SC Page beserta jumlah perubahannya (dari cache project, lihat utils/collaborators). Hanya tampil untuk
// project yang punya halaman SC. Satu elemen akar, agar mudah dibungkus (mis. CoachTarget) oleh pemanggil.
// Logika tampilan ada di utils/collaborators (fungsi murni, diuji tanpa React).
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { collaboratorRows, collaboratorSummary, editCountKey } from '../utils/collaborators';
import type { CollaboratorRow } from '../utils/collaborators';
import { Tag, Txt } from './ui';

export type CollaboratorListProps = {
  projectId: string;
};

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  body: { borderTopColor: c.line, borderTopWidth: 1, padding: 12, gap: 12 },
  row: { gap: 2 },
  rowHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
}));

function CollaboratorRowView({ row }: { row: CollaboratorRow }) {
  const { t } = useI18n();
  const s = useStyles();
  const isOthers = row.kind === 'others';
  const countText = t(editCountKey(row.editCount), { n: row.editCount });
  return (
    <View style={s.row}>
      <View style={s.rowHead}>
        <Txt variant="rowTitle" style={{ flexShrink: 1 }}>
          {isOthers ? t('collab.others') : row.name}
        </Txt>
        {row.role ? (
          <Tag label={t(`collab.role.${row.role}`)} tone={row.role === 'creator' ? 'brand' : 'neutral'} />
        ) : null}
      </View>
      {isOthers ? <Txt variant="small">{t('collab.othersHint')}</Txt> : <Txt variant="small">{t('collab.pn', { pn: row.pn })}</Txt>}
      {row.joinedText !== '' ? <Txt variant="small">{t('collab.joined', { time: row.joinedText })}</Txt> : null}
      {row.editState === 'edited' ? (
        <Txt variant="small">
          {row.lastEditText !== '' ? `${t('collab.lastEdit', { time: row.lastEditText })} · ${countText}` : countText}
        </Txt>
      ) : null}
      {row.editState === 'none' ? <Txt variant="small">{t('collab.noEdits')}</Txt> : null}
    </View>
  );
}

export default function CollaboratorList({ projectId }: CollaboratorListProps) {
  const { c } = useTheme();
  const { t } = useI18n();
  const s = useStyles();
  const { state } = useStore();
  const [expanded, setExpanded] = useState(false);

  const project = state.projects.find((p) => p.id === projectId);
  const summary = collaboratorSummary(project);
  if (!summary.visible) return null;
  const rows = collaboratorRows(project);

  return (
    <View style={s.wrap}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={t('collab.toggleA11y', { n: summary.count })}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <Ionicons name="people-outline" size={20} color={c.ink3} />
        <Txt variant="rowTitle" style={{ flex: 1, flexShrink: 1 }}>
          {t('collab.header', { n: summary.count })}
        </Txt>
        <Ionicons
          name="chevron-down"
          size={20}
          color={c.ink3}
          style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}
        />
      </Pressable>
      {expanded ? (
        <View style={s.body}>
          {rows.length === 0 ? <Txt variant="small">{t('collab.empty')}</Txt> : null}
          {rows.map((row) => (
            <CollaboratorRowView key={row.key} row={row} />
          ))}
          {summary.lastEditor ? (
            <Txt variant="small">
              {summary.lastEditor.atText !== ''
                ? t('collab.lastEditorAt', { name: summary.lastEditor.name, time: summary.lastEditor.atText })
                : t('collab.lastEditor', { name: summary.lastEditor.name })}
            </Txt>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
