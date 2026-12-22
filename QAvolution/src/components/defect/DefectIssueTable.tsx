// Phase 10 Part 3 (task 4.2): tabel tiket defect Jira berhalaman (Requirement 8.1 sampai 8.9, 13.5).
// Kolom: Jira Key, Judul (teks biasa, satu baris), Created, Update, Assignee, Reporter, Priority,
// Status berlencana, dan Project saat "Semua project". Page_Size 10/20/50/100; halaman kembali ke 1
// saat Page_Size atau sumber data (`load`) berubah. Gulir horizontal hanya di dalam tabel.
// Respons usang diabaikan lewat token permintaan. Tanpa throw: `load` mengembalikan ClientResult.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../i18n/I18nProvider';
import type { ClientResult } from '../../services/confluence';
import type { JiraSearchResult } from '../../services/jiraClient';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { IssueRow } from '../../utils/defectIssueRow';
import {
  ACTION_COLUMN_WIDTH,
  HEADER_HEIGHT,
  ROW_HEIGHT,
  type TicketAction,
} from '../../utils/defectTableActions';
import { normalizeSearchTerm, SEARCH_MAX_LENGTH } from '../../utils/defectSearch';
import { jiraProjectCode } from '../../utils/jiraIssueLink';
import {
  DEFAULT_PAGE_SIZE,
  ELLIPSIS,
  PAGE_SIZES,
  hasNextPage,
  hasPrevPage,
  pageCount,
  pageRange,
  parsePageSize,
  shouldShowPager,
  visiblePages,
  type PageSize,
} from '../../utils/pagination';
import { Button, Card, EmptyState, Input, Notice, Skeleton, StatusDot, Tag, Txt } from '../ui';
import SelectField from './SelectField';
import TicketRowMenuButton from './TicketRowMenu';
import { priorityTone, statusTone } from './defectTone';

export type DefectIssueLoader = (startAt: number, maxResults: number) => Promise<ClientResult<JiraSearchResult>>;

type Props = {
  /** Pencarian Jira untuk cakupan saat ini. Objek baru berarti cakupan berubah (kembali ke halaman 1). */
  load: DefectIssueLoader;
  /** Naik saat tombol segarkan ditekan atau setelah tiket dibuat. */
  refreshKey: number;
  /** Tampilkan kolom Project (saat filter "Semua project"). */
  showProject: boolean;
  /** Pilihan dari menu â‹® pada baris tiket. */
  onAction?: (issue: IssueRow, action: TicketAction) => void;
  /** Menonaktifkan tombol â‹® (mis. saat hapus berjalan). */
  actionsDisabled?: boolean;
  /** Teks saat hasil kosong. Kosong: teks bawaan tabel. */
  emptyText?: string;
  /** Judul kotak tabel. Kosong: judul bawaan ("Jira Defect Tickets"). */
  title?: string;
  /** Tampilkan field pencarian di bawah judul (hanya Defect Tracker; halaman hasil tidak mengaktifkan). */
  searchable?: boolean;
  /** Teks pencarian yang sedang berlaku (dimiliki pemanggil). Kosong: tanpa pencarian. */
  searchTerm?: string;
  /** Dipanggil dengan teks ternormalisasi saat tombol cari ditekan, setelah jeda mengetik, atau saat dihapus. */
  onSearch?: (term: string) => void;
};

/** Jeda berhenti mengetik sebelum pencarian dikirim (Requirement 47.2). */
export const SEARCH_DEBOUNCE_MS = 600;

type Column = { id: string; labelKey: string; width: number };

const BASE_COLUMNS: Column[] = [
  { id: 'key', labelKey: 'defect.table.col.key', width: 130 },
  { id: 'title', labelKey: 'defect.table.col.title', width: 240 },
  { id: 'created', labelKey: 'defect.table.col.created', width: 110 },
  { id: 'updated', labelKey: 'defect.table.col.updated', width: 110 },
  { id: 'assignee', labelKey: 'defect.table.col.assignee', width: 150 },
  { id: 'reporter', labelKey: 'defect.table.col.reporter', width: 150 },
  { id: 'priority', labelKey: 'defect.table.col.priority', width: 110 },
  { id: 'status', labelKey: 'defect.table.col.status', width: 130 },
];
const PROJECT_COLUMN: Column = { id: 'project', labelKey: 'defect.table.col.project', width: 110 };

/** Kolom tabel; kolom Project disisipkan setelah Jira Key saat semua project ditampilkan. */
export function tableColumns(showProject: boolean): Column[] {
  return showProject ? [BASE_COLUMNS[0], PROJECT_COLUMN, ...BASE_COLUMNS.slice(1)] : BASE_COLUMNS;
}

/** Tanggal YYYY-MM-DD dari teks waktu Jira, '-' bila kosong. */
export function shortDate(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '-';
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; total: number; issues: IssueRow[] };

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
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  searchBox: { justifyContent: 'center' },
  searchIcon: { position: 'absolute', left: 12 },
  searchClear: { position: 'absolute', right: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  barText: { flexShrink: 1 },
  sizeBox: { width: 168 },
  pager: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  pageBtn: {
    minWidth: 36,
    height: 36,
    paddingHorizontal: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: c.surface,
  },
}));

export default function DefectIssueTable({
  load,
  refreshKey,
  showProject,
  onAction,
  actionsDisabled,
  emptyText,
  title,
  searchable,
  searchTerm,
  onSearch,
}: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  // Pencarian: teks di kolom input; dikirim lewat tombol cari keyboard atau setelah jeda 600 ms.
  const applied = searchTerm ?? '';
  const [input, setInput] = useState(applied);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearDebounce = () => {
    if (debounce.current !== null) {
      clearTimeout(debounce.current);
      debounce.current = null;
    }
  };
  const submitSearch = (text: string) => {
    clearDebounce();
    const term = normalizeSearchTerm(text);
    if (term !== applied) onSearch?.(term);
  };
  const onChangeSearch = (text: string) => {
    setInput(text);
    clearDebounce();
    debounce.current = setTimeout(() => {
      debounce.current = null;
      submitSearch(text);
    }, SEARCH_DEBOUNCE_MS);
  };
  const clearSearch = () => {
    setInput('');
    submitSearch('');
  };
  useEffect(() => clearDebounce, []);
  const searching = !!searchable && applied !== '';
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [retry, setRetry] = useState(0);
  const token = useRef(0);

  // Cakupan baru: kembali ke halaman 1 (render yang sama, sebelum efek pencarian berjalan).
  const [scope, setScope] = useState<DefectIssueLoader>(() => load);
  if (scope !== load) {
    setScope(() => load);
    setPage(1);
  }

  useEffect(() => {
    const mine = ++token.current;
    setState({ kind: 'loading' });
    load((page - 1) * pageSize, pageSize).then(
      (r) => {
        if (mine !== token.current) return; // respons usang
        if (!r.ok) {
          setState({ kind: 'error', message: r.message });
          return;
        }
        // Halaman di luar jangkauan (mis. data berkurang): pindah ke halaman terakhir.
        const count = pageCount(r.value.total, pageSize);
        if (count > 0 && page > count) {
          setPage(count);
          return;
        }
        setState({ kind: 'ready', total: r.value.total, issues: r.value.issues });
      },
      () => {
        if (mine === token.current) setState({ kind: 'error', message: t('defect.error.generic') });
      },
    );
  }, [load, page, pageSize, refreshKey, retry, t]);

  const onPageSize = useCallback((v: string) => {
    const n = parsePageSize(v);
    setPageSize(n);
    setPage(1);
  }, []);

  const columns = tableColumns(showProject);
  const tableWidth = columns.reduce((n, col) => n + col.width, 0);

  const cell = (col: Column, issue: IssueRow): React.ReactNode => {
    switch (col.id) {
      case 'key':
        return (
          <Txt variant="mono" style={{ fontWeight: '600' }}>
            {issue.key}
          </Txt>
        );
      case 'project':
        return <Txt variant="sub">{jiraProjectCode(issue.key) ?? '-'}</Txt>;
      case 'title':
        return (
          <Txt variant="body" numberOfLines={1}>
            {issue.summary || '-'}
          </Txt>
        );
      case 'created':
        return <Txt variant="sub">{shortDate(issue.created)}</Txt>;
      case 'updated':
        return <Txt variant="sub">{shortDate(issue.updated)}</Txt>;
      case 'assignee':
        return <Txt variant="sub" numberOfLines={1}>{issue.assignee || '-'}</Txt>;
      case 'reporter':
        return <Txt variant="sub" numberOfLines={1}>{issue.reporter || '-'}</Txt>;
      case 'priority':
        return issue.priority ? <StatusDot label={issue.priority} tone={priorityTone(issue.priority)} /> : <Txt variant="sub">-</Txt>;
      case 'status':
        return issue.status ? <Tag label={issue.status} tone={statusTone(issue.status)} /> : <Txt variant="sub">-</Txt>;
      default:
        return null;
    }
  };

  let body: React.ReactNode;
  if (state.kind === 'loading') {
    body = (
      <View style={{ gap: 8 }} accessibilityLabel={t('defect.table.loading')}>
        <Skeleton height={36} />
        <Skeleton height={36} />
        <Skeleton height={36} />
      </View>
    );
  } else if (state.kind === 'error') {
    body = (
      <View style={{ gap: 8 }}>
        <Notice text={t('defect.table.loadFailed', { message: state.message })} />
        <Button label={t('defect.actions.retry')} variant="secondary" onPress={() => setRetry((n) => n + 1)} />
      </View>
    );
  } else if (state.issues.length === 0) {
    body = <EmptyState body={searching ? t('defect.table.search.empty') : (emptyText ?? t('defect.table.empty'))} />;
  } else {
    body = (
      <View style={{ flexDirection: 'row' }}>
      <ScrollView horizontal showsHorizontalScrollIndicator nestedScrollEnabled style={{ flex: 1 }}>
        <View style={{ width: tableWidth }}>
          <View style={s.headerRow}>
            {columns.map((col) => (
              <View key={col.id} style={[s.cell, { width: col.width }]}>
                <Txt variant="label">{t(col.labelKey)}</Txt>
              </View>
            ))}
          </View>
          {state.issues.map((issue) => (
            <View key={issue.key} style={s.row}>
              {columns.map((col) => (
                <View key={col.id} style={[s.cell, { width: col.width }]}>
                  {cell(col, issue)}
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ width: ACTION_COLUMN_WIDTH }}>
        <View style={[s.headerRow, { justifyContent: 'center' }]} />
        {state.issues.map((issue) => (
          <View key={issue.key} style={s.actionCell}>
            <TicketRowMenuButton
              accessibilityLabel={t('defect.table.action.label', { key: issue.key })}
              disabled={!!actionsDisabled}
              onSelect={(action) => onAction?.(issue, action)}
            />
          </View>
        ))}
      </View>
      </View>
    );
  }

  const total = state.kind === 'ready' ? state.total : 0;
  const count = pageCount(total, pageSize);
  const { from, to } = pageRange(page, pageSize, total);

  return (
    <Card>
      <View style={{ gap: 12 }}>
        <Txt variant="title">{title ?? t('defect.table.title')}</Txt>
        {searchable ? (
          <View style={s.searchBox}>
            <Input
              value={input}
              onChangeText={onChangeSearch}
              onSubmitEditing={() => submitSearch(input)}
              placeholder={t('defect.table.search.placeholder')}
              accessibilityLabel={t('defect.table.search.placeholder')}
              returnKeyType="search"
              maxLength={SEARCH_MAX_LENGTH}
              autoCapitalize="none"
              autoCorrect={false}
              style={{ paddingLeft: 40, paddingRight: 44 }}
            />
            <View style={s.searchIcon} pointerEvents="none">
              <Ionicons name="search-outline" size={18} color={c.ink3} />
            </View>
            {input !== '' ? (
              <Pressable
                onPress={clearSearch}
                accessibilityRole="button"
                accessibilityLabel={t('defect.table.search.clear')}
                style={s.searchClear}
              >
                <Ionicons name="close-circle" size={18} color={c.ink3} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {body}
        {state.kind === 'ready' && shouldShowPager(total) ? (
          <View style={s.bar}>
            <Txt variant="meta" style={s.barText}>
              {t('defect.table.footer.showing', { from, to, total })}
            </Txt>
            <View style={s.sizeBox}>
              <SelectField
                label={t('defect.table.rowsPerPage')}
                value={String(pageSize)}
                options={PAGE_SIZES.map((n) => ({ value: String(n), label: t('defect.table.footer.perPage', { n }) }))}
                onChange={onPageSize}
              />
            </View>
            <View style={s.pager}>
              <Pressable
                onPress={() => setPage((p) => Math.max(1, p - 1))}
                disabled={!hasPrevPage(page)}
                accessibilityRole="button"
                accessibilityLabel={t('defect.table.footer.prev')}
                accessibilityState={{ disabled: !hasPrevPage(page) }}
                style={[s.navBtn, !hasPrevPage(page) && { opacity: 0.4 }]}
              >
                <Ionicons name="chevron-back" size={16} color={c.ink2} />
                <Txt variant="sub" color={c.ink}>
                  {t('defect.table.footer.prev')}
                </Txt>
              </Pressable>
              {visiblePages(page, count).map((p, i) =>
                p === ELLIPSIS ? (
                  <Txt key={`e${i}`} variant="sub" style={{ paddingHorizontal: 4 }}>
                    {ELLIPSIS}
                  </Txt>
                ) : (
                  <Pressable
                    key={p}
                    onPress={() => setPage(p)}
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
                onPress={() => setPage((p) => Math.min(count, p + 1))}
                disabled={!hasNextPage(page, count)}
                accessibilityRole="button"
                accessibilityLabel={t('defect.table.footer.next')}
                accessibilityState={{ disabled: !hasNextPage(page, count) }}
                style={[s.navBtn, !hasNextPage(page, count) && { opacity: 0.4 }]}
              >
                <Txt variant="sub" color={c.ink}>
                  {t('defect.table.footer.next')}
                </Txt>
                <Ionicons name="chevron-forward" size={16} color={c.ink2} />
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Card>
  );
}
