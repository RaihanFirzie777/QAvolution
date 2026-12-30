// Phase 10 Part 3 (task 4.1 sampai 4.3): tes murni dan pemeriksaan sumber ringan untuk komponen defect,
// mengikuti pola tes komponen yang ada (tanpa react-native-testing-library).
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import { DICT } from '../../../i18n/locales';
import { distinctColors, donutSegments } from '../DefectCharts';
import { shortDate, tableColumns } from '../DefectIssueTable';
import { jiraBrowseUrl, priorityTone, statusTone } from '../defectTone';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const keysIn = (text: string) => [...text.matchAll(/t\('(defect\.[^']+)'/g)].map((m) => m[1]);

describe('defectTone', () => {
  it('maps Jira status and priority names to theme tones', () => {
    expect(statusTone('Done')).toBe('ok');
    expect(statusTone('In Progress')).toBe('brand');
    expect(statusTone('Open')).toBe('warn');
    expect(statusTone('Rejected')).toBe('danger');
    expect(statusTone('Whatever')).toBe('neutral');
    expect(priorityTone('Highest')).toBe('danger');
    expect(priorityTone('High')).toBe('warn');
    expect(priorityTone('Medium')).toBe('brand');
    expect(priorityTone('Low')).toBe('ok');
  });

  it('builds the Jira browse link', () => {
    expect(jiraBrowseUrl('BRIMO25-12')).toBe('https://jira.bri.co.id/browse/BRIMO25-12');
  });
});

describe('DefectCharts helpers', () => {
  it('donut segments cover the full circumference', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 50 }), { minLength: 1, maxLength: 8 }), (counts) => {
        const items = counts.map((count, i) => ({ label: `s${i}`, count }));
        const segs = donutSegments(items, 100);
        const total = counts.reduce((a, b) => a + b, 0);
        if (total === 0) return segs.length === 0;
        const sum = segs.reduce((a, s) => a + s.length, 0);
        return Math.abs(sum - 100) < 1e-6 && segs.every((s) => s.offset <= 0);
      }),
    );
  });

  it('distinctColors avoids reusing a colour while the pool has free ones', () => {
    const map = distinctColors(['Open', 'Reopened', 'Done'], (l) => (l === 'Done' ? 'green' : 'orange'), ['blue', 'grey']);
    expect(map.get('Open')).toBe('orange');
    expect(map.get('Reopened')).toBe('blue');
    expect(map.get('Done')).toBe('green');
  });

  it('uses react-native-svg, onLayout width, skeleton while loading, per-section empty text, and the 100 ticket note', () => {
    const src = read('components/defect/DefectCharts.tsx');
    expect(src).toMatch(/from 'react-native-svg'/);
    expect(src).toMatch(/strokeDasharray/);
    expect(src).toMatch(/<Rect/);
    expect(src).toMatch(/<Polyline/);
    expect(src).toMatch(/onLayout/);
    expect(src).not.toMatch(/ScrollView/);
    expect(src).toMatch(/CHART_DAYS = 14/);
    for (const k of ['defect.chart.loading', 'defect.chart.empty', 'defect.chart.limit', 'defect.chart.status', 'defect.chart.priority', 'defect.chart.perDay']) {
      expect(src).toContain(`'${k}'`);
    }
    // Saat Pencarian_Grafik dimuat seluruh isi kartu berupa Skeleton; tidak ada lagi EmptyState seluruh kartu.
    expect(src).toMatch(/if \(loading\) \{\s*body = \(\s*<View style=\{\{ gap: 10 \}\} accessibilityLabel=\{t\('defect\.chart\.loading'\)\}>\s*<Skeleton/);
    expect(src).not.toMatch(/EmptyState/);
  });

  // Phase 13 Defect Rate (task 99.4): asersi struktur kartu sesuai mockup menggantikan asersi donat per nama
  // status dan label Priority di kiri. **Validates: Requirements 101.1, 101.2, 101.3, 101.5, 101.9, 101.10, 101.11, 102.4**
  describe('Kartu_Grafik Phase 13', () => {
    const src = read('components/defect/DefectCharts.tsx');
    const between = (from: string, to: string) => {
      const a = src.indexOf(from);
      const b = src.indexOf(to, a + 1);
      expect([from, a > -1, b > a]).toEqual([from, true, true]);
      return src.slice(a, b);
    };

    it('mengimpor hitungan kategori dan Priority saja; StatusDonut, countByStatus, dan statusTone dihapus', () => {
      expect(src).toContain("import { countByPriority, countPerDay, type CountItem } from '../../utils/defectCharts';");
      expect(src).toContain("import { priorityTone } from './defectTone';");
      expect(src).toMatch(/import \{[^}]*\btype CategoryView\b[^}]*\} from '\.\.\/\.\.\/utils\/defectRate'/);
      expect(src).toMatch(/categories: CategoryView;/);
      expect(src).toMatch(/export default function DefectCharts\(\{[^}]*\bcategories\b[^}]*\}: Props\)/);
      for (const gone of ['StatusDonut', 'countByStatus', 'statusTone', 'byStatus', 'defect.chart.scopeTotal']) {
        expect([gone, src.includes(gone)]).toEqual([gone, false]);
      }
    });

    it('urutan: judul, Label_Cakupan, status, priority, rate, ringkasan, per hari, catatan batas', () => {
      const main = src.slice(src.indexOf('export default function DefectCharts'));
      const inOrder = (text: string, order: string[]) => {
        const pos = order.map((k) => text.indexOf(k));
        for (let i = 0; i < order.length; i++) expect([order[i], pos[i] > -1]).toEqual([order[i], true]);
        expect(pos).toEqual([...pos].sort((a, b) => a - b));
      };
      // Isi `body` (bukan loading): empat bagian berurutan.
      inOrder(main.slice(main.indexOf('} else {')), [
        "{t('defect.chart.status')}</Txt>",
        '<CategoryDonut categories={categories} />',
        "{t('defect.chart.priority')}</Txt>",
        '<PriorityBars items={byPriority} width={width} />',
        "{t('defect.rate.title')}</Txt>",
        '<RateCard rate={rate} />',
        '<RateSummary categories={categories} />',
        "{t('defect.chart.perDay')}</Txt>",
        '<PerDayLine ',
      ]);
      // Kartu: judul, Label_Cakupan, isi, lalu catatan batas 100 tiket.
      inOrder(main.slice(main.indexOf('<Card>')), [
        "{t('defect.chart.title')}",
        '{scopeLabel}',
        '{body}',
        "{t('defect.chart.limit')}",
      ]);
      // Label_Cakupan tepat di bawah judul sebagai subtitle.
      expect(main).toMatch(/<Txt variant="title">\{t\('defect\.chart\.title'\)\}<\/Txt>\s*<Txt variant="sub">\{scopeLabel\}<\/Txt>/);
    });

    it('CategoryDonut: Skeleton, statusFailed, lalu empty bila total 0, tiga warna tema dan track c.neutralTile', () => {
      const donut = between('function CategoryDonut(', 'function PriorityBars(');
      const loading = donut.indexOf("if (categories.kind === 'loading') return <Skeleton");
      const failed = donut.indexOf("if (categories.kind === 'error') return <Txt variant=\"sub\">{t('defect.chart.statusFailed')}</Txt>;");
      const empty = donut.indexOf("if (counts.total === 0) return <Txt variant=\"sub\">{t('defect.chart.empty')}</Txt>;");
      const svg = donut.indexOf('<Svg');
      for (const p of [loading, failed, empty, svg]) expect(p).toBeGreaterThan(-1);
      expect([loading, failed, empty, svg]).toEqual([loading, failed, empty, svg].sort((a, b) => a - b));
      // Tiga Kategori_Status dengan warna tema tetap, bukan warna per nama status Jira.
      expect(donut).toContain("{ key: 'open', label: t('defect.chart.cat.open'), count: counts.open, color: c.warn }");
      expect(donut).toContain("{ key: 'inProgress', label: t('defect.chart.cat.inProgress'), count: counts.inProgress, color: c.brand }");
      expect(donut).toContain("{ key: 'done', label: t('defect.chart.cat.done'), count: counts.done, color: c.ok }");
      expect(donut).toMatch(/<Circle cx=\{size \/ 2\} cy=\{size \/ 2\} r=\{r\} stroke=\{c\.neutralTile\}/);
      expect(donut).toMatch(/stroke=\{i\.color\}[\s\S]*strokeDasharray=\{`\$\{segs\[idx\]\.length\} \$\{circ\}`\}/);
      // Total_Defect besar dan "Total" di tengah, legenda titik warna + label + angka tebal.
      expect(donut).toMatch(/<View style=\{s\.donutCenter\}>\s*<Txt variant="h2"[^>]*>\{counts\.total\}<\/Txt>\s*<Txt variant="small">\{t\('defect\.chart\.donutTotal'\)\}<\/Txt>/);
      expect(donut).toContain('<View style={[s.dot, { backgroundColor: i.color }]} />');
      expect(donut).toMatch(/\{i\.label\}[\s\S]*<Txt variant="body" style=\{\[s\.num, \{ textAlign: 'right' \}\]\}>\s*\{i\.count\}/);
      expect(src).toMatch(/num: \{ fontFamily: font\.bold, color: c\.ink/);
    });

    it('PriorityBars: label dan angka di atas batang selebar kartu, track c.neutralTile, warna priorityTone; kosong → empty', () => {
      const bars = between('function PriorityBars(', 'function PerDayLine(');
      expect(bars).toContain('distinctColors(items.map((i) => i.label), (l) => toneFill(priorityTone(l), c), colorPool(c))');
      const head = bars.indexOf('<View style={s.barHead}>');
      const label = bars.indexOf('{i.label}', head);
      const count = bars.indexOf('{i.count}', head);
      const svg = bars.indexOf('<Svg width={width} height={barH}>', head);
      for (const p of [head, label, count, svg]) expect(p).toBeGreaterThan(-1);
      expect([head, label, count, svg]).toEqual([head, label, count, svg].sort((a, b) => a - b));
      expect(bars).toContain('<Rect x={0} y={0} width={width} height={barH} rx={barH / 2} fill={c.neutralTile} />');
      expect(bars).toContain('width={Math.max(2, (i.count / max) * width)} height={barH} rx={barH / 2} fill={fill}');
      expect(bars).toMatch(/s\.num/);
      // Bagian BY PRIORITY menampilkan defect.chart.empty bila tidak ada tiket.
      expect(src).toMatch(/byPriority\.length === 0 \? \(\s*<Txt variant="sub">\{t\('defect\.chart\.empty'\)\}<\/Txt>/);
    });

    it('RateSummary: Skeleton, Tanda_Kosong dengan defect.rate.failed, kotak c.surface2/c.line, c.danger dan c.ok tebal', () => {
      const sum = between('function RateSummary(', 'export default function DefectCharts');
      const loading = sum.indexOf("if (categories.kind === 'loading') return <Skeleton");
      const failed = sum.indexOf("if (categories.kind === 'error')");
      expect(loading).toBeGreaterThan(-1);
      expect(failed).toBeGreaterThan(loading);
      expect(sum).toMatch(/<View style=\{s\.summary\} accessible accessibilityLabel=\{t\('defect\.rate\.failed'\)\}>\s*<Txt variant="body">\{RATE_EMPTY\}<\/Txt>/);
      expect(src).toContain('summary: { backgroundColor: c.surface2, borderColor: c.line, borderWidth: 1');
      expect(sum).toContain("t('defect.rate.unresolved', { n: counts.unresolved })");
      expect(sum).toContain("t('defect.rate.breakdown', { open: counts.open, inProgress: counts.inProgress })");
      expect(sum).toContain("t('defect.rate.done', { n: counts.done })");
      expect(sum).toMatch(/color=\{c\.danger\} style=\{\{ fontFamily: font\.bold \}\}>\s*\{unresolved\}/);
      expect(sum).toContain('{` ${breakdown} • `}');
      expect(sum).toMatch(/color=\{c\.ok\} style=\{\{ fontFamily: font\.bold \}\}>\s*\{done\}/);
      // Urutan anak teks: unresolved, rincian + pemisah, Done (lastIndexOf melewati accessibilityLabel).
      expect(sum.lastIndexOf('{unresolved}')).toBeLessThan(sum.indexOf('{` ${breakdown} • `}'));
      expect(sum.indexOf('{` ${breakdown} • `}')).toBeLessThan(sum.lastIndexOf('{done}'));
    });

    it('semua warna dari tema: tanpa hex, rgb/rgba, warna bernama, atau Alert', () => {
      expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(src).not.toMatch(/\brgba?\(/);
      expect(src).not.toMatch(/\b(fill|stroke|color|backgroundColor|borderColor)[=:]\s*\{?\s*['"](?!none['"])/);
      expect(src).not.toMatch(/\bAlert\b/);
    });
  });

  // Phase 12 Enhancement 2 (task 68.4): Kartu_Defect_Rate menggantikan grafik "Dibuat oleh".
  // **Validates: Requirements 68.13, 68.14, 68.15, 68.16, 68.17, 68.18**
  it('Kartu_Defect_Rate dari prop rate sesudah Priority, dan baris total memakai total Jira', () => {
    const src = read('components/defect/DefectCharts.tsx');
    expect(src).toContain('rate: DefectRateView;');
    expect(src).toMatch(
      /import \{[^}]*\bformatRate\b[^}]*\bRATE_EMPTY\b[^}]*\bRATE_NOTE_KEY\b[^}]*\btype DefectRateView\b[^}]*\} from '\.\.\/\.\.\/utils\/defectRate'/,
    );
    expect(src).toMatch(/export default function DefectCharts\(\{[^}]*\brate\b[^}]*\}: Props\)/);
    // Section Defect Rate di posisi bekas grafik "Dibuat oleh": sesudah Priority, sebelum tiket per hari.
    expect(src).toMatch(/\{t\('defect\.rate\.title'\)\}<\/Txt>\s*<RateCard rate=\{rate\} \/>/);
    const order = ["t('defect.chart.status')", "t('defect.chart.priority')", "<RateCard rate={rate} />", "t('defect.chart.perDay')"].map(
      (k) => src.indexOf(k),
    );
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(src.indexOf("t('defect.chart.priority')")).toBeLessThan(src.lastIndexOf("t('defect.rate.title')"));
    // RateCard: Skeleton saat loading, formatRate saat ok, selain itu Tanda_Kosong dengan keterangan alasannya.
    const card = src.slice(src.indexOf('function RateCard('), src.indexOf('export default function DefectCharts'));
    expect(card).toContain("if (rate.kind === 'loading') return <Skeleton");
    expect(card).toContain("rate.kind === 'ok' ? formatRate(rate.value, lang) : RATE_EMPTY");
    expect(card).toContain("t('defect.rate.caption', { total: rate.total, n: rate.scenarios })");
    expect(card).toContain('t(RATE_NOTE_KEY[rate.kind])');
    expect(card.indexOf('<Skeleton')).toBeLessThan(card.indexOf('formatRate(rate.value, lang)'));
    // Grafik "Dibuat oleh" dihapus.
    for (const gone of ['countByReporter', 'byReporter', 'defect.chart.reporter']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    // Task 98.2: Label_Cakupan (prop scopeLabel) tepat di bawah judul menggantikan baris scopeTotal.
    expect(src).toMatch(/scopeLabel: string;/);
    expect(src).toMatch(/export default function DefectCharts\(\{[^}]*\bscopeLabel\b[^}]*\}: Props\)/);
    expect(src).toMatch(/<Txt variant="title">\{t\('defect\.chart\.title'\)\}<\/Txt>\s*<Txt variant="sub">\{scopeLabel\}<\/Txt>/);
    expect(src).not.toContain('defect.chart.scopeTotal');
    // Catatan batas 100 tiket tetap ada.
    expect(src).toContain("t('defect.chart.limit')");
    expect(DICT.id['defect.rate.title']).toBe('Defect Rate');
    expect(DICT.en['defect.rate.title']).toBe('Defect Rate');
    // Task 99.1 (Requirement 101.12): keterangan rate memakai Total_Defect.
    expect(DICT.id['defect.rate.caption']).toBe('{total} total defect / {n} scenario');
    expect(DICT.en['defect.rate.caption']).toBe('{total} total defects / {n} scenarios');
    expect(DICT.id['defect.rate.unlinked']).toBe('Key Jira Task tidak terhubung ke project di Workspace');
    expect(DICT.en['defect.rate.unlinked']).toBe('The Jira Task key is not linked to a project in Workspace');
    expect(DICT.id['defect.rate.noScenario']).toBe('Project dalam cakupan belum punya scenario');
    expect(DICT.en['defect.rate.noScenario']).toBe('Projects in scope have no scenarios yet');
    expect(DICT.id['defect.rate.failed']).toBe('Defect Rate gagal dimuat');
    expect(DICT.en['defect.rate.failed']).toBe('Could not load the Defect Rate');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['defect.chart.reporter']).toBeUndefined();
      // Task 99.1: baris scopeTotal digantikan Label_Cakupan; kuncinya dihapus.
      expect(DICT[lang]['defect.chart.scopeTotal']).toBeUndefined();
    }
  });

  it('shows the 100 ticket note only when more tickets match than the chart uses (Requirement 7.5)', () => {
    const src = read('components/defect/DefectCharts.tsx');
    expect(src).toContain("showChartLimitNote(total) ? <Txt variant=\"meta\">{t('defect.chart.limit')}</Txt> : null");
    expect(src).not.toMatch(/^\s*<Txt variant="meta">\{t\('defect\.chart\.limit'\)\}<\/Txt>\s*$/m);
  });
});

describe('DefectIssueTable', () => {
  it('adds the Project column only for all projects', () => {
    expect(tableColumns(false).map((c) => c.id)).toEqual([
      'key', 'title', 'created', 'updated', 'assignee', 'reporter', 'priority', 'status',
    ]);
    expect(tableColumns(true).map((c) => c.id)).toEqual([
      'key', 'project', 'title', 'created', 'updated', 'assignee', 'reporter', 'priority', 'status',
    ]);
  });

  it('shortens Jira timestamps', () => {
    expect(shortDate('2025-03-04T10:00:00.000+0700')).toBe('2025-03-04');
    expect(shortDate('')).toBe('-');
  });

  const src = read('components/defect/DefectIssueTable.tsx');
  it('renders Jira Key and Title as plain text (no Linking, link role, underline, or link color)', () => {
    const keyCase = src.slice(src.indexOf("case 'key':"), src.indexOf("case 'project':"));
    const titleCase = src.slice(src.indexOf("case 'title':"), src.indexOf("case 'created':"));
    for (const part of [keyCase, titleCase]) {
      expect(part).not.toMatch(/Pressable|onPress|Linking|accessibilityRole|textDecorationLine|c\.brand/);
    }
    expect(titleCase).toMatch(/numberOfLines=\{1\}/);
    expect(src).not.toMatch(/Linking|jiraBrowseUrl|onOpenIssue|textDecorationLine/);
  });

  it('offers page sizes, resets to page 1, and scrolls only the table', () => {
    expect(src).toMatch(/sizes=\{PAGE_SIZES\}/);
    expect(src).toMatch(/useCallback\(\(n: number\) => \{\s*setPageSize\(parsePageSize\(n\)\);\s*setPage\(1\);\s*\}, \[\]\)/);
    expect(src).not.toMatch(/<SelectField/);
    expect(src).not.toMatch(/Segmented/);
    expect(src.match(/ScrollView horizontal/g)).toHaveLength(1);
    expect(src).toMatch(/mine !== token\.current/);
    expect(src).toContain("'defect.actions.retry'");
    expect(src).toContain("'defect.table.empty'");
    expect(src).toContain("'defect.table.footer.showing'");
  });

  it('shows the range text under the title and the shared TablePager below the table (task 65.2)', () => {
    // Pemilih "Baris per halaman" di atas tabel dihapus: tidak ada label teks terpisah.
    expect(src).not.toMatch(/<Txt variant="label">\{t\('defect\.table\.rowsPerPage'\)\}/);
    // Urutan: judul, Teks_Rentang, isi tabel, Pager.
    const title = src.indexOf('<Txt variant="title">');
    const range = src.indexOf("'defect.table.footer.showing'");
    const body = src.indexOf('{body}', range);
    const pager = src.indexOf('<TablePager');
    expect(title).toBeGreaterThan(-1);
    expect(range).toBeGreaterThan(title);
    expect(body).toBeGreaterThan(range);
    expect(pager).toBeGreaterThan(body);
    expect(src).toMatch(/<Txt variant="meta" accessibilityLiveRegion="polite">\s*\{t\('defect\.table\.footer\.showing', \{ from, to, total \}\)\}/);
    expect(src).toContain(
      '<TablePager page={page} total={total} pageSize={pageSize} sizes={PAGE_SIZES} onPage={setPage} onPageSize={onPageSize} />',
    );
    expect(src).toMatch(/import TablePager from '\.\.\/TablePager'/);
    // Keduanya tampil hanya saat data siap; tampil walau satu halaman.
    expect(src).toContain("const showPager = state.kind === 'ready' && shouldShowPager(total);");
    expect(src.match(/\{showPager \? \(/g)).toHaveLength(2);
    // Footer lama dihapus: tombol berlabel, nomor halaman, SelectField, dan gayanya.
    for (const k of ["'defect.table.footer.prev'", "'defect.table.footer.next'", "'defect.table.footer.perPage'", "'defect.table.page'"]) {
      expect(src).not.toContain(k);
    }
    expect(src).not.toMatch(/<SelectField|import SelectField/);
    expect(src).not.toMatch(/\b(ELLIPSIS|hasNextPage|hasPrevPage|visiblePages)\b/);
    expect(src).not.toMatch(/\b(bar|barText|sizeBox|pager|pageBtn|navBtn): \{/);
  });

  it('keeps DefectResultPage using the shared table', () => {
    expect(read('components/defect/DefectResultPage.tsx')).toMatch(/<DefectIssueTable/);
  });

  it('keeps the action column outside the horizontal ScrollView, with a ⋮ button and a closable menu', () => {
    expect(src).toMatch(/onAction\?: \(issue: IssueRow, action: TicketAction\) => void/);
    expect(src).toMatch(/actionsDisabled\?: boolean/);
    expect(src).toContain("'defect.table.action.label'");
    // Menu ⋮ dipakai bersama lewat TicketRowMenu (tombol, Modal, back sistem ada di sana).
    expect(src).toMatch(/import TicketRowMenuButton from '\.\/TicketRowMenu'/);
    expect(src).not.toMatch(/<Modal|useBackClosable|TICKET_ACTIONS|ActionButton/);
    const menu = read('components/defect/TicketRowMenu.tsx');
    expect(menu).toContain('ellipsis-vertical');
    expect(menu).toMatch(/useBackClosable\(visible, onClose\)/);
    expect(menu).toMatch(/statusBarTranslucent/);
    expect(menu).toMatch(/actions = TICKET_ACTIONS/);
    expect(menu).toMatch(/actions\.map/);
    // Kolom aksi berada setelah penutup ScrollView.
    expect(src.indexOf('</ScrollView>')).toBeLessThan(src.indexOf('<TicketRowMenuButton'));
    expect(src).toMatch(/height: ROW_HEIGHT/);
  });
});

describe('defect component i18n keys', () => {
  it('every defect.* key used by the components exists in id and en', () => {
    const used = new Set(
      ['DefectCharts.tsx', 'DefectIssueTable.tsx', 'TicketRowMenu.tsx'].flatMap((f) =>
        keysIn(read(`components/defect/${f}`)),
      ),
    );
    for (const s of ['1-Critical', '2-High', '3-Medium', '4-Low']) used.add(`defect.severity.${s}`);
    const extra = ['defect.table.col.key', 'defect.table.col.project', 'defect.table.col.status'];
    for (const k of [...used, ...extra]) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
  });
});
