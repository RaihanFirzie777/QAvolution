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

  it('uses react-native-svg, onLayout width, skeleton, empty state, and the 100 ticket note', () => {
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
    expect(card).toContain("t('defect.rate.caption', { open: rate.open, n: rate.scenarios })");
    expect(card).toContain('t(RATE_NOTE_KEY[rate.kind])');
    expect(card.indexOf('<Skeleton')).toBeLessThan(card.indexOf('formatRate(rate.value, lang)'));
    // Grafik "Dibuat oleh" dihapus.
    for (const gone of ['countByReporter', 'byReporter', 'defect.chart.reporter']) {
      expect([gone, src.includes(gone)]).toEqual([gone, false]);
    }
    expect(src).toContain("t('defect.chart.scopeTotal', { n: total })");
    expect(src.indexOf("t('defect.chart.title')")).toBeLessThan(src.indexOf("t('defect.chart.scopeTotal'"));
    // Catatan batas 100 tiket tetap ada.
    expect(src).toContain("t('defect.chart.limit')");
    expect(DICT.id['defect.rate.title']).toBe('Defect Rate');
    expect(DICT.en['defect.rate.title']).toBe('Defect Rate');
    expect(DICT.id['defect.rate.caption']).toBe('{open} defect terbuka dari {n} scenario');
    expect(DICT.en['defect.rate.caption']).toBe('{open} open defects out of {n} scenarios');
    expect(DICT.id['defect.rate.unlinked']).toBe('Key Jira Task tidak terhubung ke project di Workspace');
    expect(DICT.en['defect.rate.unlinked']).toBe('The Jira Task key is not linked to a project in Workspace');
    expect(DICT.id['defect.rate.noScenario']).toBe('Project dalam cakupan belum punya scenario');
    expect(DICT.en['defect.rate.noScenario']).toBe('Projects in scope have no scenarios yet');
    expect(DICT.id['defect.rate.failed']).toBe('Defect Rate gagal dimuat');
    expect(DICT.en['defect.rate.failed']).toBe('Could not load the Defect Rate');
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['defect.chart.reporter']).toBeUndefined();
      expect(DICT[lang]['defect.chart.scopeTotal']).toContain('{n}');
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
