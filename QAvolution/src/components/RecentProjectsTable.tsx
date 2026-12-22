// src/components/RecentProjectsTable.tsx
// Phase 11 Part 3 findings: tabel project terbaru di bagian "Scenario Projects" Dashboard (paling banyak
// RECENT_PROJECTS_LIMIT baris). Tinggi mengikuti isi: tiap project punya padding sendiri dan tidak ada ruang kosong
// yang tersisa. Tanpa project, satu pesan kosong ditampilkan. Kolom: Judul, Status, Terakhir diakses.

import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { RECENT_PROJECTS_LIMIT } from '../store/projectActivity';
import { statusGroup, type WorkspaceGroupKey } from '../store/workspaceSummary';
import { makeStyles } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import type { Project } from '../types/scenario';
import { formatLastActivity } from '../utils/lastActivityLabel';
import { Tag, Txt, type Tone } from './ui';

/** Padding vertikal tiap baris project (dp). Tinggi tabel mengikuti isi: tanpa ruang kosong yang tersisa. */
export const RECENT_ROW_PADDING = 16;

const COL_STATUS = 100;
const COL_DATE = 88;

const STATUS_TONE: Record<WorkspaceGroupKey, Tone> = { done: 'ok', inProgress: 'brand', draft: 'neutral' };

const useStyles = makeStyles((c) => ({
  table: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    overflow: 'hidden',
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: c.surface2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: RECENT_ROW_PADDING,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: c.line },
  colName: { flex: 1, minWidth: 0, paddingRight: 8 },
  colStatus: { width: COL_STATUS, alignItems: 'flex-start' },
  colDate: { width: COL_DATE },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 28 },
}));

export type RecentProjectsTableProps = {
  /** Project terbaru, paling baru dulu. Lebih dari RECENT_PROJECTS_LIMIT dipotong. */
  rows: readonly Project[];
  /** Pesan saat belum ada baris (belum ada project sama sekali). Tampil di dalam tabel, di bawah judul kolom. */
  emptyText: string;
  /** Baris diketuk. */
  onOpen: (project: Project) => void;
  /** Hint aksesibilitas per baris (mis. "Draft · lanjut ke edit"); kosong = tanpa hint. */
  hintFor?: (project: Project) => string | undefined;
};

export default function RecentProjectsTable({ rows, emptyText, onOpen, hintFor }: RecentProjectsTableProps) {
  const s = useStyles();
  const { t, locale } = useI18n();
  const shown = rows.slice(0, RECENT_PROJECTS_LIMIT);

  return (
    <View style={s.table} testID="recent-projects-table">
      <View style={s.headRow}>
        <View style={s.colName}>
          <Txt variant="label">{t('dash.recent.colTitle')}</Txt>
        </View>
        <View style={s.colStatus}>
          <Txt variant="label">{t('dash.recent.colStatus')}</Txt>
        </View>
        <View style={s.colDate}>
          <Txt variant="label">{t('dash.recent.colLast')}</Txt>
        </View>
      </View>
      {shown.length === 0 ? (
        <View style={s.empty}>
          <Txt variant="sub" style={{ textAlign: 'center' }}>
            {emptyText}
          </Txt>
        </View>
      ) : (
        <View>
          {shown.map((project, i) => {
            const group = statusGroup(project.status);
            const statusLabel = t(`ws.status.${group}`);
            const last = formatLastActivity(project.lastActivityAt ?? project.createdAt, locale);
            return (
              <Pressable
                key={project.id}
                onPress={() => onOpen(project)}
                accessibilityRole="button"
                accessibilityLabel={t('dash.recent.rowLabel', { title: project.title, status: statusLabel, date: last.date })}
                accessibilityHint={hintFor?.(project)}
                style={({ pressed }) => [s.row, i > 0 && s.rowBorder, pressed && { opacity: 0.7 }]}
              >
                <View style={s.colName}>
                  <Txt variant="rowTitle" numberOfLines={2}>
                    {project.title}
                  </Txt>
                </View>
                <View style={s.colStatus}>
                  <Tag label={statusLabel} tone={STATUS_TONE[group]} />
                </View>
                <View style={s.colDate}>
                  <Txt variant="sub">{last.date}</Txt>
                  {last.time !== '' && <Txt variant="meta">{last.time}</Txt>}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
