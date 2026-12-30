// src/components/CollaboratorList.tsx
// Phase 11 Part 2 task 21.1 (Requirement 13.2, 13.3): daftar collaborator project.
// Phase 13 Part 2 (Requirement 83.4): isi sheet Collaborators di Detail Project (tanpa header lipat). Baris anggota:
// avatar inisial, nama, peran, lalu "PN x • Edited SC waktu (nx)" atau "PN x • Belum ada perubahan". Baris "Lainnya"
// dan pengubah terakhir tetap. Hanya tampil untuk project yang punya halaman SC. Satu elemen akar.
// Logika tampilan ada di utils/collaborators (fungsi murni, diuji tanpa React).
import React from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { collabInitials, collaboratorRows, collaboratorSummary } from '../utils/collaborators';
import type { CollaboratorRow } from '../utils/collaborators';
import { Tag, Txt } from './ui';

export type CollaboratorListProps = {
  projectId: string;
};

const useStyles = makeStyles((c) => ({
  wrap: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.brandTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowHead: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
}));

function CollaboratorRowView({ row }: { row: CollaboratorRow }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const isOthers = row.kind === 'others';
  const edited =
    row.editState === 'edited'
      ? t('collab.editedLine', { time: row.lastEditText !== '' ? row.lastEditText : '–', n: row.editCount })
      : null;
  let detail: string;
  if (isOthers) {
    detail = edited !== null ? `${t('collab.othersHint')} • ${edited}` : t('collab.othersHint');
  } else {
    const pn = t('collab.pn', { pn: row.pn });
    if (edited !== null) detail = `${pn} • ${edited}`;
    else if (row.editState === 'none') detail = `${pn} • ${t('collab.noEdits')}`;
    else detail = pn;
  }
  return (
    <View style={s.row}>
      <View style={s.avatar}>
        <Txt variant="rowTitle" color={c.brand}>
          {isOthers ? '?' : collabInitials(row.name)}
        </Txt>
      </View>
      <View style={s.rowText}>
        <View style={s.rowHead}>
          <Txt variant="rowTitle" style={{ flexShrink: 1 }}>
            {isOthers ? t('collab.others') : row.name}
          </Txt>
          {row.role ? (
            <Tag label={t(`collab.role.${row.role}`)} tone={row.role === 'creator' ? 'brand' : 'neutral'} />
          ) : null}
        </View>
        <Txt variant="small">{detail}</Txt>
      </View>
    </View>
  );
}

export default function CollaboratorList({ projectId }: CollaboratorListProps) {
  const { t } = useI18n();
  const s = useStyles();
  const { state } = useStore();

  const project = state.projects.find((p) => p.id === projectId);
  const summary = collaboratorSummary(project);
  if (!summary.visible) return null;
  const rows = collaboratorRows(project);

  return (
    <View style={s.wrap}>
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
  );
}
