// Phase 10 Part 3 (task 4.1): grafik defect (Requirement 7.1, 7.2, 7.4, 7.5, 7.6).
// Donat per Status, batang per Priority, Kartu_Defect_Rate (Phase 12 Enhancement 2, Requirement 68.13 sampai 68.16;
// menggantikan grafik "Dibuat oleh"), dan garis tiket dibuat per hari (14 hari terakhir), dengan legenda berupa
// baris teks dan angka. Defect_Rate dihitung pemanggil (prop `rate`, utils/defectRate). Data grafik
// dari satu pencarian 100 tiket terbaru (pemanggil); baris total memakai `total` respons Jira, dan
// catatan batas 100 tiket hanya tampil bila total tiket yang cocok lebih dari 100.
// Lebar mengikuti kontainer lewat onLayout, jadi tidak ada gulir horizontal di HP kecil.
import React, { useMemo, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect } from 'react-native-svg';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { Palette } from '../../theme/palette';
import { countByPriority, countByStatus, countPerDay, type CountItem } from '../../utils/defectCharts';
import type { IssueRow } from '../../utils/defectIssueRow';
import { formatRate, RATE_EMPTY, RATE_NOTE_KEY, type DefectRateView } from '../../utils/defectRate';
import { showChartLimitNote } from '../../utils/defectTracker';
import { Card, EmptyState, Skeleton, toneColors, Txt } from '../ui';
import { priorityTone, statusTone } from './defectTone';

export const CHART_DAYS = 14;

type Props = {
  issues: readonly IssueRow[];
  loading: boolean;
  /** Jumlah tiket yang cocok (total dari searchIssues). Catatan batas tampil bila lebih dari 100. */
  total: number;
  /** Tampilan Defect_Rate dari defectRateView (Requirement 68.13). */
  rate: DefectRateView;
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
  swatch: { width: 10, height: 10, borderRadius: 5 },
  donutWrap: { flexDirection: 'row', alignItems: 'center', gap: 16, flexWrap: 'wrap' },
  legend: { flex: 1, minWidth: 120, gap: 6 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  divider: { height: 1, backgroundColor: c.line },
}));

function toneFill(tone: ReturnType<typeof statusTone>, c: Palette): string {
  return toneColors(tone, c).fg;
}

/**
 * Warna per label: warna tone bila belum dipakai label sebelumnya, selain itu warna tema berikutnya
 * yang belum dipakai, agar legenda tetap bisa dibedakan.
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

function Legend({ items, color }: { items: CountItem[]; color: (label: string) => string }) {
  const s = useStyles();
  return (
    <View style={s.legend}>
      {items.map((i) => (
        <View key={i.label} style={s.legendRow}>
          <View style={[s.swatch, { backgroundColor: color(i.label) }]} />
          <Txt variant="sub" style={{ flex: 1 }} numberOfLines={1}>
            {i.label}
          </Txt>
          <Txt variant="sub" style={{ fontVariant: ['tabular-nums'] }}>
            {i.count}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function StatusDonut({ items }: { items: CountItem[] }) {
  const { c } = useTheme();
  const s = useStyles();
  const size = 120;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const segs = donutSegments(items, circ);
  const map = distinctColors(items.map((i) => i.label), (l) => toneFill(statusTone(l), c), colorPool(c));
  const color = (label: string) => map.get(label) ?? c.ink3;
  const total = items.reduce((n, i) => n + i.count, 0);
  return (
    <View style={s.donutWrap}>
      <View accessible accessibilityLabel={items.map((i) => `${i.label} ${i.count}`).join(', ')}>
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.line} strokeWidth={stroke} fill="none" />
          {items.map((i, idx) => (
            <Circle
              key={i.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={color(i.label)}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${segs[idx].length} ${circ}`}
              strokeDashoffset={segs[idx].offset}
              rotation={-90}
              origin={`${size / 2}, ${size / 2}`}
            />
          ))}
        </Svg>
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="title">{total}</Txt>
        </View>
      </View>
      <Legend items={items} color={color} />
    </View>
  );
}

/**
 * Grafik batang horizontal per label. `preferred` memberi warna utama per label (warna tone Priority);
 * tanpa `preferred`, warna diambil berurutan dari warna tema.
 */
function CountBars({ items, width, preferred }: { items: CountItem[]; width: number; preferred?: (label: string) => string }) {
  const { c } = useTheme();
  const max = Math.max(1, ...items.map((i) => i.count));
  const pool = colorPool(c);
  const map = distinctColors(items.map((i) => i.label), preferred ?? (() => pool[0]), pool);
  const rowH = 22;
  const labelW = Math.min(110, Math.max(70, width * 0.3));
  const numW = 32;
  const barMax = Math.max(10, width - labelW - numW);
  return (
    <View style={{ gap: 6 }} accessible accessibilityLabel={items.map((i) => `${i.label} ${i.count}`).join(', ')}>
      {items.map((i) => {
        const fill = map.get(i.label) ?? c.ink3;
        return (
          <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Txt variant="sub" numberOfLines={1} style={{ width: labelW }}>
              {i.label}
            </Txt>
            <Svg width={barMax} height={rowH}>
              <Rect x={0} y={4} width={barMax} height={rowH - 8} rx={4} fill={c.neutralTile} />
              <Rect x={0} y={4} width={Math.max(2, (i.count / max) * barMax)} height={rowH - 8} rx={4} fill={fill} />
            </Svg>
            <Txt variant="sub" style={{ width: numW, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
              {i.count}
            </Txt>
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
 * Tanda_Kosong dengan alasannya (Requirement 68.14 sampai 68.16).
 */
function RateCard({ rate }: { rate: DefectRateView }) {
  const { t, lang } = useI18n();
  if (rate.kind === 'loading') return <Skeleton height={48} />;
  const big = rate.kind === 'ok' ? formatRate(rate.value, lang) : RATE_EMPTY;
  const note =
    rate.kind === 'ok'
      ? t('defect.rate.caption', { open: rate.open, n: rate.scenarios })
      : t(RATE_NOTE_KEY[rate.kind]);
  return (
    <View accessible accessibilityLabel={`${t('defect.rate.title')}: ${big}, ${note}`} style={{ gap: 2 }}>
      <Txt variant="h2" style={{ fontVariant: ['tabular-nums'] }}>{big}</Txt>
      <Txt variant="sub">{note}</Txt>
    </View>
  );
}

export default function DefectCharts({ issues, loading, total, rate, today }: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };
  const byStatus = useMemo(() => countByStatus(issues), [issues]);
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
  } else if (issues.length === 0) {
    body = <EmptyState body={t('defect.chart.empty')} />;
  } else {
    body = (
      <View style={{ gap: 16 }}>
        <View style={s.section}>
          <Txt variant="label">{t('defect.chart.status')}</Txt>
          <StatusDonut items={byStatus} />
        </View>
        <View style={s.divider} />
        <View style={s.section}>
          <Txt variant="label">{t('defect.chart.priority')}</Txt>
          {width > 0 ? <CountBars items={byPriority} width={width} preferred={(l) => toneFill(priorityTone(l), c)} /> : null}
        </View>
        <View style={s.divider} />
        <View style={s.section}>
          <Txt variant="label">{t('defect.rate.title')}</Txt>
          <RateCard rate={rate} />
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
        {!loading && issues.length > 0 ? <Txt variant="sub">{t('defect.chart.scopeTotal', { n: total })}</Txt> : null}
        {body}
        {!loading && showChartLimitNote(total) ? <Txt variant="meta">{t('defect.chart.limit')}</Txt> : null}
      </View>
    </Card>
  );
}
