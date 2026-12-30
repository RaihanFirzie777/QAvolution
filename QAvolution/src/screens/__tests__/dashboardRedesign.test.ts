// Phase 13 Dashboard Redesign: Tes_Sumber atas screens/DashboardScreen.tsx.
// Bagian per area tampilan; task berikutnya menambah describe sendiri (Progres_Sprint, Riwayat_Terakhir, umum).
import * as fs from 'fs';
import * as path from 'path';

import { interpolate } from '../../i18n/I18nProvider';
import { DICT } from '../../i18n/locales';
import { formatPercent1, sprintExecution } from '../../utils/dashboardView';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const dash = read('screens/DashboardScreen.tsx');

/** Jumlah kemunculan `needle` di `hay`. */
const count = (hay: string, needle: string) => hay.split(needle).length - 1;

/** Blok JSX `<Button ... />` yang memuat indeks `at`. */
function buttonBlockAt(src: string, at: number): string {
  const start = src.lastIndexOf('<Button', at);
  const end = src.indexOf('/>', at);
  if (start < 0 || end < 0) throw new Error('Button block not found');
  return src.slice(start, end + 2);
}

describe('header Kartu_Sprint (Requirement 105.4 sampai 105.7)', () => {
  // Sasaran dash.sprint di ActiveProductSections (yang lain membungkus EmptyState tanpa produk aktif).
  const sprintAt = dash.indexOf('<CoachTarget id="dash.sprint">', dash.indexOf('function ActiveProductSections'));
  const titleAt = dash.indexOf('<Txt variant="title">{productName}</Txt>', sprintAt);
  const dateAt = dash.indexOf('formatSprintDate(sprintWindow.startDate)', titleAt);
  const daysAt = dash.indexOf("t('dash.sprintDays', { n: workingDayCount })", dateAt);
  const notEditingAt = dash.indexOf('{!editing && (', daysAt);
  const setAt = dash.indexOf("label={t('dash.sprintSet')}", notEditingAt);
  const editingAt = dash.indexOf('{editing && (', setAt);

  it('urutan: nama produk (title) → rentang tanggal → dash.sprintDays → {!editing && ( → tombol dash.sprintSet', () => {
    expect(sprintAt).toBeGreaterThan(-1);
    expect(titleAt).toBeGreaterThan(sprintAt);
    expect(dateAt).toBeGreaterThan(titleAt);
    expect(daysAt).toBeGreaterThan(dateAt);
    expect(notEditingAt).toBeGreaterThan(daysAt);
    expect(setAt).toBeGreaterThan(notEditingAt);
  });

  it('rentang tanggal tebal (Txt variant="rowTitle") dengan tanggal mulai dan akhir', () => {
    const rowTitleAt = dash.lastIndexOf('<Txt variant="rowTitle">', dateAt);
    expect(rowTitleAt).toBeGreaterThan(titleAt);
    expect(dash.indexOf('formatSprintDate(sprintWindow.endDate)', dateAt)).toBeLessThan(daysAt);
  });

  it('tombol dash.sprintSet kecil, secondary, tanpa ikon, dan hanya ada satu', () => {
    const block = buttonBlockAt(dash, setAt);
    expect(block).toContain('variant="secondary"');
    expect(block).toContain('size="sm"');
    expect(block).toContain('onPress={openForm}');
    expect(block).not.toContain('icon=');
    expect(block).not.toContain('calendar-outline');
    expect(count(dash, "t('dash.sprintSet')")).toBe(1);
  });

  it('form atur tanggal (Simpan, Atur ulang, Batal) berada di dalam {editing && (', () => {
    expect(editingAt).toBeGreaterThan(setAt);
    const cardEnd = dash.indexOf('</Card>', editingAt);
    const saveAt = dash.indexOf("label={t('dash.sprintSave')}", editingAt);
    const resetAt = dash.indexOf("label={t('dash.sprintReset')}", editingAt);
    const cancelAt = dash.indexOf("label={t('dash.sprintCancel')}", editingAt);
    for (const at of [saveAt, resetAt, cancelAt]) {
      expect(at).toBeGreaterThan(editingAt);
      expect(at).toBeLessThan(cardEnd);
    }
    expect(count(dash, "t('dash.sprintSave')")).toBe(1);
    expect(count(dash, "t('dash.sprintReset')")).toBe(1);
    expect(count(dash, "t('dash.sprintCancel')")).toBe(1);
    // Cabang lama `editing ? form : Button` tidak ada lagi.
    expect(dash).not.toMatch(/\{editing \? \(/);
  });

  it('form tetap memakai DateField dan CalendarPicker mulai/akhir', () => {
    const cardEnd = dash.indexOf('</Card>', editingAt);
    const form = dash.slice(editingAt, cardEnd);
    expect(count(form, '<DateField')).toBe(2);
    expect(count(form, '<CalendarPicker')).toBe(2);
    expect(form).toContain('onPress={handleSave}');
    expect(form).toContain('onPress={handleReset}');
    expect(form).toContain('onPress={() => setEditing(false)}');
  });
});

describe('Progres_Sprint di Kartu_Statistik_TC (Requirement 106)', () => {
  const firstStatsAt = dash.indexOf('<Stats');
  const secondStatsAt = dash.indexOf('<Stats', firstStatsAt + 1);
  const spStart = dash.indexOf('function SprintProgress(');
  const spEnd = dash.indexOf('\nfunction ', spStart + 1);
  const sp = dash.slice(spStart, spEnd);

  it('tepat dua <Stats dan <SprintProgress di Card kedua sebelum <Stats kedua', () => {
    expect(count(dash, '<Stats')).toBe(2);
    expect(firstStatsAt).toBeGreaterThan(-1);
    expect(secondStatsAt).toBeGreaterThan(firstStatsAt);
    const secondCardAt = dash.lastIndexOf('<Card>', secondStatsAt);
    expect(secondCardAt).toBeGreaterThan(firstStatsAt);
    const progressAt = dash.indexOf('<SprintProgress execution={execution} />', secondCardAt);
    expect(progressAt).toBeGreaterThan(secondCardAt);
    expect(progressAt).toBeLessThan(secondStatsAt);
    expect(count(dash, '<SprintProgress')).toBe(1);
  });

  it('execution dihitung dengan sprintExecution({ ... total: counts.testCases })', () => {
    const callAt = dash.indexOf('sprintExecution({', dash.indexOf('function ActiveProductSections'));
    expect(callAt).toBeGreaterThan(-1);
    const call = dash.slice(callAt, dash.indexOf('})', callAt) + 2);
    expect(call).toContain('pass: counts.pass');
    expect(call).toContain('fail: counts.fail');
    expect(call).toContain('blocked: counts.blocked');
    expect(call).toContain('total: counts.testCases');
  });

  it('persen diformat dengan formatPercent1(execution.percent, lang)', () => {
    expect(spStart).toBeGreaterThan(-1);
    expect(spEnd).toBeGreaterThan(spStart);
    expect(sp).toContain('formatPercent1(execution.percent, lang)');
  });

  it('urutan: label dash.sprintProgress → nilai dash.sprintProgressValue → bar → segmen Pass, Fail, Blocked', () => {
    const labelAt = sp.indexOf("t('dash.sprintProgress')");
    const valueAt = sp.indexOf("t('dash.sprintProgressValue'", labelAt);
    const barAt = sp.indexOf('accessibilityRole="progressbar"', valueAt);
    const passAt = sp.indexOf('${seg.pass}%', barAt);
    const okAt = sp.indexOf('c.ok', passAt);
    const failAt = sp.indexOf('${seg.fail}%', okAt);
    const dangerAt = sp.indexOf('c.danger', failAt);
    const blockedAt = sp.indexOf('${seg.blocked}%', dangerAt);
    const warnAt = sp.indexOf('c.warn', blockedAt);
    expect(labelAt).toBeGreaterThan(-1);
    expect(valueAt).toBeGreaterThan(labelAt);
    expect(barAt).toBeGreaterThan(valueAt);
    expect(passAt).toBeGreaterThan(barAt);
    expect(okAt).toBeGreaterThan(passAt);
    expect(failAt).toBeGreaterThan(okAt);
    expect(dangerAt).toBeGreaterThan(failAt);
    expect(blockedAt).toBeGreaterThan(dangerAt);
    expect(warnAt).toBeGreaterThan(blockedAt);
  });

  it('bar: track c.neutralTile, borderRadius, progressbar dengan label dash.sprintProgressA11y, warna dari useTheme', () => {
    expect(sp).toContain('useTheme()');
    expect(sp).toContain('backgroundColor: c.neutralTile');
    expect(sp).toContain('borderRadius');
    expect(sp).toContain("overflow: 'hidden'");
    expect(sp).toContain('accessibilityRole="progressbar"');
    expect(sp).toContain("accessibilityLabel={t('dash.sprintProgressA11y', vars)}");
    expect(sp).toContain('now: Math.round(execution.percent)');
  });

  describe('contoh teks nilai lewat kamus', () => {
    const valueText = (lang: 'id' | 'en', pass: number, fail: number, blocked: number, total: number) => {
      const e = sprintExecution({ pass, fail, blocked, total });
      return interpolate(DICT[lang]['dash.sprintProgressValue'], {
        done: e.executed,
        total: e.total,
        pct: formatPercent1(e.percent, lang),
      });
    };

    it('3 Pass, 1 Fail, 0 Blocked dari 58 → "4 / 58 (6,9%)" dan "4 / 58 (6.9%)"', () => {
      expect(valueText('id', 3, 1, 0, 58)).toBe('4 / 58 (6,9%)');
      expect(valueText('en', 3, 1, 0, 58)).toBe('4 / 58 (6.9%)');
    });

    it('total 0 → "0 / 0 (0,0%)" dan "0 / 0 (0.0%)"', () => {
      expect(valueText('id', 0, 0, 0, 0)).toBe('0 / 0 (0,0%)');
      expect(valueText('en', 0, 0, 0, 0)).toBe('0 / 0 (0.0%)');
    });
  });
});

describe('Riwayat_Terakhir (Requirement 107)', () => {
  const tagAt = dash.indexOf('<Tag label={tm(a.type)} tone="brand" />');
  const timeAt = dash.indexOf('formatHistoryTime(a.createdAt, lang, now)');
  const descAt = dash.indexOf('historyDescriptionParts(tm(a.description))');

  it('waktu ringkas memakai formatHistoryTime(a.createdAt, lang, now), tanpa formatTimestamp', () => {
    expect(timeAt).toBeGreaterThan(-1);
    expect(dash).not.toContain('formatTimestamp');
  });

  it('Tag jenis tone="brand" sebelum Txt waktu dalam satu View baris (row, space-between)', () => {
    expect(tagAt).toBeGreaterThan(-1);
    expect(timeAt).toBeGreaterThan(tagAt);
    const rowAt = dash.lastIndexOf('<View style={{', tagAt);
    const rowOpen = dash.slice(rowAt, dash.indexOf('>', rowAt) + 1);
    expect(rowOpen).toContain("flexDirection: 'row'");
    expect(rowOpen).toContain("justifyContent: 'space-between'");
    const rowClose = dash.indexOf('</View>', tagAt);
    expect(timeAt).toBeLessThan(rowClose);
    // Txt waktu berada setelah Tag, di View yang sama.
    const timeTxtAt = dash.lastIndexOf('<Txt', timeAt);
    expect(timeTxtAt).toBeGreaterThan(tagAt);
    expect(count(dash, 'tone="brand"')).toBe(1);
  });

  it('deskripsi lewat historyDescriptionParts(tm(a.description)) dengan font.semibold (judul) dan font.mono (key Jira)', () => {
    expect(descAt).toBeGreaterThan(timeAt);
    const descEnd = dash.indexOf('</ListGroup>', descAt);
    const desc = dash.slice(descAt, descEnd);
    expect(desc).toContain("p.kind === 'bold'");
    expect(desc).toContain('fontFamily: font.semibold');
    expect(desc).toContain("p.kind === 'mono'");
    expect(desc).toContain('fontFamily: font.mono');
  });

  it('daftar di-scroll dengan HISTORY_MAX_HEIGHT = 376 dan nestedScrollEnabled', () => {
    expect(dash).toMatch(/const HISTORY_MAX_HEIGHT = 376;/);
    expect(dash).toContain('maxHeight: HISTORY_MAX_HEIGHT');
    expect(dash).toContain('nestedScrollEnabled');
  });

  it('riwayat kosong memakai dash.historyEmpty', () => {
    expect(dash).toContain("t('dash.historyEmpty')");
  });
});

describe('umum (Requirement 108)', () => {
  const files = ['screens/DashboardScreen.tsx', 'components/RecentProjectsTable.tsx'] as const;

  it.each(files)('%s tanpa literal hex dan rgba(', (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(src).not.toContain('rgba(');
  });

  it.each(files)('%s tanpa Alert.alert', (rel) => {
    expect(read(rel)).not.toContain('Alert.alert');
  });

  it.each(['dash.product', 'dash.newProject', 'dash.recent', 'dash.viewAll', 'dash.sprint'])(
    'CoachTarget %s masih ada di DashboardScreen',
    (id) => {
      expect(dash).toContain(`<CoachTarget id="${id}">`);
    },
  );
});
