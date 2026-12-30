// Phase 10 (task 35.2, Requirement 36.4): tabel draft tiket berhalaman. Data lokal, tanpa Jira dan tanpa tautan.
// Kolom data digeser horizontal; kolom aksi ⋮ tetap di kanan, di luar ScrollView (pola DefectIssueTable).
// Pembuatan dialog Hapus draft menjadi tugas pemanggil (utils/draftDeleteDialog); tabel hanya melaporkan aksi.
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { ACTION_COLUMN_WIDTH, HEADER_HEIGHT, ROW_HEIGHT, type TicketAction } from '../../utils/defectTableActions';
import { DRAFT_COLUMNS, draftRowCells, type DraftColumnId, type DraftRowCells } from '../../utils/draftTable';
import { ELLIPSIS, PAGE_SIZES, visiblePages } from '../../utils/pagination';
import { draftStatusKey, draftPage, type TicketDraftItem } from '../../utils/ticketDraft';
import { Card, EmptyState, StatusDot, Tag, Txt } from '../ui';
import SelectField from './SelectField';
import TicketRowMenuButton from './TicketRowMenu';
import { priorityTone } from './defectTone';

export type DraftTicketTableProps = {
  drafts: TicketDraftItem[];
  onAction: (item: TicketDraftItem, action: TicketAction) => void;
  /** Menonaktifkan tombol ⋮ (mis. saat pembuatan tiket berjalan). */
  actionsDisabled?: boolean;
  defaultPageSize?: number;
};

export const DRAFT_TABLE_PAGE_SIZE = 10;

const useStyles = makeStyles((c) => ({
  headerRow: {
    flexDirection: 'row',
    height: HEADER_HEIGHT,
    alignItems: 'center',
    backgroundColor: c.surface2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: c.line, height: ROW_HEIGHT, alignItems: 'center' },
  actionCell: { height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: c.line },
  cell: { paddingHorizontal: 8, paddingVertical: 8, justifyContent: 'center' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 4 },
  pageBtn: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));

const TABLE_WIDTH = DRAFT_COLUMNS.reduce((n, col) => n + col.width, 0);

export default function DraftTicketTable({
  drafts,
  onAction,
  actionsDisabled = false,
  defaultPageSize = DRAFT_TABLE_PAGE_SIZE,
}: DraftTicketTableProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [pageNo, setPageNo] = useState(1);

  // Halaman dijepit ke rentang yang ada (mis. setelah draft dihapus atau keluar saat batch).
  const view = draftPage(drafts, pageNo, pageSize);
  const { page, pageCount: count, from, to, total } = view;

  const cell = (id: DraftColumnId, cells: DraftRowCells): React.ReactNode => {
    switch (id) {
      case 'title':
        return (
          <Txt variant="body" numberOfLines={1}>
            {cells.title}
          </Txt>
        );
      case 'priority':
        return cells.priority === '-' ? (
          <Txt variant="sub">-</Txt>
        ) : (
          <StatusDot label={cells.priority} tone={priorityTone(cells.priority)} />
        );
      case 'squad':
        return <Txt variant="sub" numberOfLines={1}>{cells.squad}</Txt>;
      case 'demand':
        return <Txt variant="sub" numberOfLines={1}>{cells.demand}</Txt>;
      case 'workingMonths':
        return <Txt variant="sub" numberOfLines={1}>{cells.workingMonths}</Txt>;
      case 'assignee':
        return <Txt variant="sub" numberOfLines={1}>{cells.assignee}</Txt>;
      case 'attachment':
        return <Txt variant="sub">{cells.attachment}</Txt>;
      case 'status':
        return (
          <Tag
            label={t(draftStatusKey(cells.status))}
            tone={cells.status === 'draft' ? 'neutral' : 'warn'}
          />
        );
      default:
        return null;
    }
  };

  const rows = view.items.map((item) => ({ item, cells: draftRowCells(item) }));

  const body =
    total === 0 ? (
      <EmptyState body={t('defect.draft.table.empty')} />
    ) : (
      <View style={{ flexDirection: 'row' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled style={{ flex: 1 }}>
          <View style={{ width: TABLE_WIDTH }}>
            <View style={s.headerRow}>
              {DRAFT_COLUMNS.map((col) => (
                <View key={col.id} style={[s.cell, { width: col.width }]}>
                  <Txt variant="label">{t(col.labelKey)}</Txt>
                </View>
              ))}
            </View>
            {rows.map(({ item, cells }) => (
              <View key={item.id} style={s.row}>
                {DRAFT_COLUMNS.map((col) => (
                  <View key={col.id} style={[s.cell, { width: col.width }]}>
                    {cell(col.id, cells)}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
        <View style={{ width: ACTION_COLUMN_WIDTH }}>
          <View style={s.headerRow} />
          {rows.map(({ item, cells }) => (
            <View key={item.id} style={s.actionCell}>
              <TicketRowMenuButton
                accessibilityLabel={t('defect.draft.action.label', { title: cells.title })}
                disabled={actionsDisabled}
                onSelect={(action) => onAction(item, action)}
              />
            </View>
          ))}
        </View>
      </View>
    );

  return (
    <Card>
      <View style={{ gap: 12 }}>
        <Txt variant="title">{t('defect.draft.table.title')}</Txt>
        <View style={{ gap: 4 }}>
          <Txt variant="label">{t('defect.table.rowsPerPage')}</Txt>
          <SelectField
            label={t('defect.table.rowsPerPage')}
            value={String(pageSize)}
            options={PAGE_SIZES.map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) => {
              setPageSize(Number(v));
              setPageNo(1);
            }}
          />
        </View>
        {body}
        {total > 0 ? (
          <View style={{ gap: 8 }}>
            <Txt variant="meta" style={{ textAlign: 'center' }}>
              {t('defect.table.showing', { from, to, total })}
            </Txt>
            <View style={s.pager}>
              <Pressable
                onPress={() => setPageNo(Math.max(1, page - 1))}
                disabled={page <= 1}
                accessibilityRole="button"
                accessibilityLabel={t('defect.table.prev')}
                accessibilityState={{ disabled: page <= 1 }}
                style={[s.pageBtn, page <= 1 && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-back" size={18} color={c.ink2} />
              </Pressable>
              {visiblePages(page, count).map((p, i) =>
                p === ELLIPSIS ? (
                  <Txt key={`e${i}`} variant="sub" style={{ paddingHorizontal: 4 }}>
                    {ELLIPSIS}
                  </Txt>
                ) : (
                  <Pressable
                    key={p}
                    onPress={() => setPageNo(p)}
                    accessibilityRole="button"
                    accessibilityLabel={t('defect.table.page', { n: p })}
                    accessibilityState={{ selected: p === page }}
                    style={[s.pageBtn, p === page && { backgroundColor: c.brand }]}
                  >
                    <Txt variant="sub" color={p === page ? c.onBrand : c.ink}>
                      {p}
                    </Txt>
                  </Pressable>
                ),
              )}
              <Pressable
                onPress={() => setPageNo(Math.min(count, page + 1))}
                disabled={page >= count}
                accessibilityRole="button"
                accessibilityLabel={t('defect.table.next')}
                accessibilityState={{ disabled: page >= count }}
                style={[s.pageBtn, page >= count && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-forward" size={18} color={c.ink2} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Card>
  );
}
