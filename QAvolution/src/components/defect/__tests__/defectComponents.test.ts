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
    expect(src).toMatch(/PAGE_SIZES\.map/);
    expect(src).toMatch(/setPageSize\(n\);\s*setPage\(1\);/);
    expect(src).toMatch(/<SelectField/);
    expect(src).not.toMatch(/Segmented/);
    expect(src.match(/ScrollView horizontal/g)).toHaveLength(1);
    expect(src).toMatch(/mine !== token\.current/);
    expect(src).toContain("'defect.actions.retry'");
    expect(src).toContain("'defect.table.empty'");
    expect(src).toContain("'defect.table.footer.showing'");
  });

  it('puts one pagination bar below the table (task 47.1, Requirement 46)', () => {
    // Pemilih "Baris per halaman" di atas tabel dihapus: tidak ada label teks terpisah.
    expect(src).not.toMatch(/<Txt variant="label">\{t\('defect\.table\.rowsPerPage'\)\}/);
    // Bar ada setelah isi tabel, memakai SelectField, dan dibungkus pada layar sempit.
    expect(src.indexOf('{body}')).toBeLessThan(src.indexOf('<SelectField'));
    expect(src.indexOf('{body}')).toBeLessThan(src.indexOf("'defect.table.footer.showing'"));
    expect(src).toMatch(/bar: \{[^}]*flexWrap: 'wrap'/);
    expect(src).toMatch(/pager: \{[^}]*flexWrap: 'wrap'/);
    // Tampil walau satu halaman; nonaktif di batas; label aksesibilitas dan teks tombol.
    expect(src).toMatch(/shouldShowPager\(total\)/);
    expect(src).toMatch(/disabled=\{!hasPrevPage\(page\)\}/);
    expect(src).toMatch(/disabled=\{!hasNextPage\(page, count\)\}/);
    expect(src.match(/accessibilityLabel=\{t\('defect\.table\.footer\.(prev|next)'\)\}/g)).toHaveLength(2);
    expect(src).toContain("'defect.table.footer.perPage'");
    expect(src).toMatch(/parsePageSize\(v\)/);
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
