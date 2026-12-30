// Phase 10 Part 3 (task 4.1), dirombak Phase 13 Defect Rate (task 99.2, Requirement 101.1 sampai 101.11):
// Kartu_Grafik "Defect charts" dengan Label_Cakupan (`scopeLabel`) sebagai subtitle, lalu berurutan:
// - BY STATUS (`CategoryDonut`): donat tiga Kategori_Status dari prop `categories` (Open `c.warn`,
//   In Progress `c.brand`, Done `c.ok`), Total_Defect dan "Total" di tengah, legenda titik + label + angka tebal.
//   Skeleton saat loading, `defect.chart.statusFailed` saat gagal, `defect.chart.empty` bila total 0.
// - BY PRIORITY (`PriorityBars`): label dan angka di atas batang selebar kartu, track `c.neutralTile`,
//   warna dari `priorityTone`. `defect.chart.empty` bila tidak ada tiket.
// - DEFECT RATE (`RateCard` + `RateSummary`): angka `formatRate` dengan keterangan "N total defects / M scenarios",
//   atau Tanda_Kosong dengan alasannya; kotak ringkasan (`c.surface2`, garis `c.line`) berisi unresolved
//   (`c.danger`, tebal), rincian Open/In Progress, dan Done (`c.ok`, tebal) dari `categories`.
// - Dibuat per hari (14 hari terakhir) dari 100 tiket terbaru (prop `issues`).
// Defect_Rate dihitung pemanggil (prop `rate`, utils/defectRate). Catatan batas 100 tiket hanya tampil bila
// total tiket yang cocok lebih dari 100. Saat Pencarian_Grafik dimuat seluruh isi berupa Skeleton; setelah itu
// keempat bagian selalu tampil. Semua warna dari tema. Lebar mengikuti kontainer lewat onLayout, jadi tidak
// ada gulir horizontal di HP kecil.
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { font, radius, type Palette } from '../../theme/palette';
import { countByPriority, countPerDay, type CountItem } from '../../utils/defectCharts';
import type { IssueRow } from '../../utils/defectIssueRow';
import { formatRate, RATE_EMPTY, RATE_NOTE_KEY, type CategoryView, type DefectRateView } from '../../utils/defectRate';
import { showChartLimitNote } from '../../utils/defectTracker';
import { Card, Skeleton, toneColors, Txt } from '../ui';
import { priorityTone } from './defectTone';

export const CHART_DAYS = 14;

type Props = {
  issues: readonly IssueRow[];
  loading: boolean;
  /** Jumlah tiket yang cocok (total dari searchIssues). Catatan batas tampil bila lebih dari 100. */
  total: number;
  /** Tampilan Defect_Rate dari defectRateView (Requirement 68.13, 101.4). */
  rate: DefectRateView;
  /** Hitungan Kategori_Status dari categoryView untuk donat dan kotak ringkasan (Requirement 101.2, 101.5). */
  categories: CategoryView;
  /** Label_Cakupan dari chartScopeLabel, subtitle di bawah judul (Requirement 101.1). */
  scopeLabel: string;
  /** Hari ini YYYY-MM-DD. Default: tanggal lokal perangkat. */
  today?: string;
};

function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Segmen donat: panjang busur dan offset per bagian, untuk Circle dengan strokeDasharray.
 * Jumlah panjang = keliling bila total > 0.
 */
export function donutSegments(items: readonly CountItem[], circumference: number): { length: number; offset: number }[] {
  const total = items.reduce((n, i) => n + i.count, 0);
  if (total <= 0) return [];
  let acc = 0;
  return items.map((i) => {
    const length = (i.count / total) * circumference;
    const seg = { length, offset: -acc };
    acc += length;
    return seg;
  });
}

const useStyles = makeStyles((c) => ({
  section: { gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  donutWrap: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  donutCenter: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  legend: { flex: 1, minWidth: 120, gap: 8 },
  num: { fontFamily: font.bold, color: c.ink, fontVariant: ['tabular-nums'] },
  barHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rateRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  summary: { backgroundColor: c.surface2, borderColor: c.line, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  divider: { height: 1, backgroundColor: c.line },
}));

function toneFill(tone: ReturnType<typeof priorityTone>, c: Palette): string {
  return toneColors(tone, c).fg;
}

/**
 * Warna per label: warna tone bila belum dipakai label sebelumnya, selain itu warna tema berikutnya
 * yang belum dipakai, agar batang tetap bisa dibedakan.
 */
export function distinctColors(labels: readonly string[], preferred: (label: string) => string, pool: readonly string[]): Map<string, string> {
  const used = new Set<string>();
  const out = new Map<string, string>();
  for (const label of labels) {
    let color = preferred(label);
    if (used.has(color)) color = pool.find((p) => !used.has(p)) ?? color;
    used.add(color);
    out.set(label, color);
  }
  return out;
}

function colorPool(c: Palette): string[] {
  return [c.brand, c.ok, c.warn, c.danger, c.ink3, c.brandTintLine, c.okLine, c.warnLine, c.dangerLine, c.lineStrong];
}

/**
 * BY STATUS: donat tiga Kategori_Status. Skeleton saat loading, teks gagal saat error,
 * `defect.chart.empty` bila Total_Defect 0 (Requirement 101.2, 101.7, 101.9, 101.10).
 */
function CategoryDonut({ categories }: { categories: CategoryView }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  if (categories.kind === 'loading') return <Skeleton height={120} />;
  if (categories.kind === 'error') return <Txt variant="sub">{t('defect.chart.statusFailed')}</Txt>;
  const { counts } = categories;
  if (counts.total === 0) return <Txt variant="sub">{t('defect.chart.empty')}</Txt>;
  const items = [
    { key: 'open', label: t('defect.chart.cat.open'), count: counts.open, color: c.warn },
    { key: 'inProgress', label: t('defect.chart.cat.inProgress'), count: counts.inProgress, color: c.brand },
    { key: 'done', label: t('defect.chart.cat.done'), count: counts.done, color: c.ok },
  ];
  const size = 120;
  const stroke = 20;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const segs = donutSegments(items, circ);
  return (
    <View style={s.donutWrap}>
      <View accessible accessibilityLabel={items.map((i) => `${i.label} ${i.count}`).join(', ')}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.neutralTile} strokeWidth={stroke} fill="none" />
          {items.map((i, idx) =>
            i.count > 0 ? (
              <Circle
                key={i.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={i.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${segs[idx].length} ${circ}`}
                strokeDashoffset={segs[idx].offset}
                rotation={-90}
                origin={`${size / 2}, ${size / 2}`}
              />
            ) : null,
          )}
        </Svg>
        <View style={s.donutCenter}>
          <Txt variant="h2" style={{ fontVariant: ['tabular-nums'] }}>{counts.total}</Txt>
          <Txt variant="small">{t('defect.chart.donutTotal')}</Txt>
        </View>
      </View>
      <View style={s.legend}>
        {items.map((i) => (
          <View key={i.key} style={s.legendRow}>
            <View style={[s.dot, { backgroundColor: i.color }]} />
            <Txt variant="body" style={{ flex: 1 }} numberOfLines={1}>
              {i.label}
            </Txt>
            <Txt variant="body" style={[s.num, { textAlign: 'right' }]}>
              {i.count}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * BY PRIORITY: per baris label kiri dan angka tebal kanan, lalu batang selebar kartu dengan track
 * `c.neutralTile` dan warna `priorityTone` (Requirement 101.3).
 */
function PriorityBars({ items, width }: { items: CountItem[]; width: number }) {
  const { c } = useTheme();
  const s = useStyles();
  const max = Math.max(1, ...items.map((i) => i.count));
  const map = distinctColors(items.map((i) => i.label), (l) => toneFill(priorityTone(l), c), colorPool(c));
  const barH = 10;
  return (
    <View style={{ gap: 10 }} accessible accessibilityLabel={items.map((i) => `${i.label} ${i.count}`).join(', ')}>
      {items.map((i) => {
        const fill = map.get(i.label) ?? c.ink3;
        return (
          <View key={i.label} style={{ gap: 4 }}>
            <View style={s.barHead}>
              <Txt variant="body" numberOfLines={1} style={{ flex: 1 }}>
                {i.label}
              </Txt>
              <Txt variant="body" style={[s.num, { textAlign: 'right' }]}>
                {i.count}
              </Txt>
            </View>
            <Svg width={width} height={barH}>
              <Rect x={0} y={0} width={width} height={barH} rx={barH / 2} fill={c.neutralTile} />
              <Rect x={0} y={0} width={Math.max(2, (i.count / max) * width)} height={barH} rx={barH / 2} fill={fill} />
            </Svg>
          </View>
        );
      })}
    </View>
  );
}

function PerDayLine({ issues, width, today }: { issues: readonly IssueRow[]; width: number; today: string }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const days = useMemo(() => countPerDay(issues, CHART_DAYS, today), [issues, today]);
  const h = 100;
  const pad = 6;
  const max = Math.max(1, ...days.map((d) => d.count));
  const step = days.length > 1 ? (width - pad * 2) / (days.length - 1) : 0;
  const pts = days.map((d, i) => ({ x: pad + i * step, y: pad + (1 - d.count / max) * (h - pad * 2) }));
  const total = days.reduce((n, d) => n + d.count, 0);
  return (
    <View style={{ gap: 4 }}>
      <View accessible accessibilityLabel={days.map((d) => `${d.date} ${d.count}`).join(', ')}>
        <Svg width={width} height={h}>
          <Line x1={pad} y1={h - pad} x2={width - pad} y2={h - pad} stroke={c.line} strokeWidth={1} />
          <Polyline points={pts.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={c.brand} strokeWidth={2} />
          {pts.map((p, i) => (
            <Circle key={days[i].date} cx={p.x} cy={p.y} r={days[i].count > 0 ? 3 : 2} fill={c.brand} />
          ))}
        </Svg>
      </View>
      <View style={s.axis}>
        <Txt variant="meta">{days[0]?.date.slice(5) ?? ''}</Txt>
        <Txt variant="meta">
          {t('defect.chart.total', { n: total })}
        </Txt>
        <Txt variant="meta">{days[days.length - 1]?.date.slice(5) ?? ''}</Txt>
      </View>
    </View>
  );
}

/**
 * Kartu_Defect_Rate: Skeleton saat `loading`, nilai `formatRate` dan keterangan jumlah saat `ok`, selain itu
 * Tanda_Kosong dengan alasannya (Requirement 68.14 sampai 68.16, 101.4, 101.8, 101.9).
 */
function RateCard({ rate }: { rate: DefectRateView }) {
  const { t, lang } = useI18n();
  const s = useStyles();
  if (rate.kind === 'loading') return <Skeleton height={48} />;
  const big = rate.kind === 'ok' ? formatRate(rate.value, lang) : RATE_EMPTY;
  const note =
    rate.kind === 'ok'
      ? t('defect.rate.caption', { total: rate.total, n: rate.scenarios })
      : t(RATE_NOTE_KEY[rate.kind]);
  return (
    <View accessible accessibilityLabel={`${t('defect.rate.title')}: ${big}, ${note}`} style={s.rateRow}>
      <Txt variant="h1" style={{ fontVariant: ['tabular-nums'] }}>{big}</Txt>
      <Txt variant="sub" style={{ flexShrink: 1 }}>{note}</Txt>
    </View>
  );
}

/**
 * Kotak ringkasan Defect Rate dari `categories`, tidak bergantung pada scenario: Skeleton saat loading,
 * Tanda_Kosong saat error, selain itu unresolved (`c.danger`), rincian, dan Done (`c.ok`)
 * (Requirement 101.5, 101.7, 101.9, 101.10).
 */
function RateSummary({ categories }: { categories: CategoryView }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  if (categories.kind === 'loading') return <Skeleton height={40} />;
  if (categories.kind === 'error') {
    return (
      <View style={s.summary} accessible accessibilityLabel={t('defect.rate.failed')}>
        <Txt variant="body">{RATE_EMPTY}</Txt>
      </View>
    );
  }
  const { counts } = categories;
  const unresolved = t('defect.rate.unresolved', { n: counts.unresolved });
  const breakdown = t('defect.rate.breakdown', { open: counts.open, inProgress: counts.inProgress });
  const done = t('defect.rate.done', { n: counts.done });
  return (
    <View style={s.summary} accessible accessibilityLabel={`${unresolved} ${breakdown}, ${done}`}>
      <Txt variant="body">
        <Txt variant="body" color={c.danger} style={{ fontFamily: font.bold }}>
          {unresolved}
        </Txt>
        {` ${breakdown} • `}
        <Txt variant="body" color={c.ok} style={{ fontFamily: font.bold }}>
          {done}
        </Txt>
      </Txt>
    </View>
  );
}

export default function DefectCharts({ issues, loading, total, rate, categories, scopeLabel, today }: Props) {
  const { t } = useI18n();
  const s = useStyles();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  const byPriority = useMemo(() => countByPriority(issues), [issues]);
  const day = today ?? localToday();

  let body: React.ReactNode;
  if (loading) {
    body = (
      <View style={{ gap: 10 }} accessibilityLabel={t('defect.chart.loading')}>
        <Skeleton height={120} />
        <Skeleton height={60} />
        <Skeleton height={100} />
      </View>
    );
  } else {
    body = (
      <View style={{ gap: 16 }}>
        <View style={s.section}>
          <Txt variant="label">{t('defect.chart.status')}</Txt>
          <CategoryDonut categories={categories} />
        </View>
        <View style={s.divider} />
        <View style={s.section}>
          <Txt variant="label">{t('defect.chart.priority')}</Txt>
          {byPriority.length === 0 ? (
            <Txt variant="sub">{t('defect.chart.empty')}</Txt>
          ) : width > 0 ? (
            <PriorityBars items={byPriority} width={width} />
          ) : null}
        </View>
        <View style={s.divider} />
        <View style={s.section}>
          <Txt variant="label">{t('defect.rate.title')}</Txt>
          <RateCard rate={rate} />
          <RateSummary categories={categories} />
        </View>
        <View style={s.divider} />
        <View style={s.section}>
          <Txt variant="label">{t('defect.chart.perDay')}</Txt>
          {width > 0 ? <PerDayLine issues={issues} width={width} today={day} /> : null}
        </View>
      </View>
    );
  }

  return (
    <Card>
      <View onLayout={onLayout} style={{ gap: 12 }}>
        <Txt variant="title">{t('defect.chart.title')}</Txt>
        <Txt variant="sub">{scopeLabel}</Txt>
        {body}
        {!loading && showChartLimitNote(total) ? <Txt variant="meta">{t('defect.chart.limit')}</Txt> : null}
      </View>
    </Card>
  );
}
