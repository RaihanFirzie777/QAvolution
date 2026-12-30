// Phase 13 task 76.1: Continue Testing tanpa card link (Requirement 75.10, 79.1 sampai 79.5). Tes sumber.
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..', '..');
const run = fs.readFileSync(path.join(SRC, 'screens/scenario/ScenarioRunScreen.tsx'), 'utf8');

describe('ScenarioRunScreen: isi layar', () => {
  it('tanpa link SC Page, Share, Collaborators, dan Jira Test Set', () => {
    for (const gone of [
      'sc.run.openScPage',
      'ShareProjectButton',
      'CollaboratorList',
      'sc.run.jiraRow',
      'sc.run.openTestSet',
      'sc.run.jiraCreate',
      'CopyLinkButton',
      'openScPage',
      'openTestSet',
      'createJiraTests',
      'jiraFieldValue',
    ]) {
      expect([gone, run.includes(gone)]).toEqual([gone, false]);
    }
  });

  it('field folder Confluence hanya selama project belum punya SC Page, dapat diedit kecuali saat kirim', () => {
    // Phase 13 Part 2 (Requirement 86.2): Mode_Baca juga menyembunyikan field folder.
    const start = run.indexOf('{!hasScPage && !readOnly ? (');
    expect(start).toBeGreaterThan(-1);
    expect(start).toBeLessThan(run.indexOf("t('sc.confluence.linkLabel')"));
    const block = run.slice(start, run.indexOf(') : null}', start));
    expect(block).toContain('onChangeText={setFolderUrl}');
    expect(block).toContain('editable={!sendBlocked}');
    expect(block).toContain('{folderError ? <Notice text={tm(folderError)}');
    // Field folder tidak dibungkus sasaran coach.
    expect(block).not.toContain('<CoachTarget');
  });

  it('tujuan kirim tetap linkUrl (SC Page atau folder) lewat prepareUpload', () => {
    expect(run).toContain('const linkUrl = hasScPage ? scPageUrl : folderUrl;');
    expect(run).toContain('prepareUpload(linkUrl)');
  });

  // Phase 13 Part 2 (Requirement 87.1, 87.2): kolom cari (bila terbuka), baris progres (bar, x/y, Open App, Done),
  // lalu chip filter; sesudahnya sync bar, daftar TC, dan Kirim Semua.
  it('header, sync bar, daftar TC, dan Kirim Semua tetap ada', () => {
    const order = [
      "placeholder={t('sc.run.search.ph')}",
      '<CoachTarget id="run.progress">',
      '<ProgressBar',
      "t('sc.run.progress', { done, total })",
      "t('sc.run.reopen')",
      "t('common.done')",
      '<CoachTarget id="run.search">',
      '<SharedSyncBar',
      '<RunTestCaseDropdown',
      '<CoachTarget id="run.sendAll">',
    ].map((m) => run.indexOf(m));
    order.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('pencarian: IconButton search di AppBar, Input dengan autoFocus dan maxLength, close menutup dan mengosongkan (Requirement 87.1)', () => {
    expect(run).toMatch(/right=\{\s*searchOpen \? null : <IconButton icon="search" label=\{t\('sc\.run\.search\.open'\)\} onPress=\{\(\) => setSearchOpen\(true\)\} \/>/);
    const input = run.slice(run.indexOf('{searchOpen ? ('), run.indexOf('<CoachTarget id="run.progress">'));
    expect(input).toContain('value={query}');
    expect(input).toContain('onChangeText={setQuery}');
    expect(input).toContain('autoFocus');
    expect(input).toContain('maxLength={100}');
    expect(input).toContain('<IconButton icon="close" label={t(\'sc.run.search.close\')} onPress={closeSearch} />');
    expect(run).toMatch(/function closeSearch\(\) \{\s*setSearchOpen\(false\);\s*setQuery\(''\);\s*\}/);
  });

  it('chip filter status dengan jumlah dari status layar; daftar terfilter memakai nomor TC asli (Requirement 87.2, 87.4)', () => {
    expect(run).toContain("const [statusFilter, setStatusFilter] = useState<TcStatusFilter>('all');");
    expect(run).toContain('const counts = tcStatusCounts(filterItems.map((it) => it.result));');
    expect(run).toContain('id: tc.id, no: i + 1, tc, result: entryFor(tc.id).result');
    expect(run).toContain('const visibleIds = new Set(filterTestCaseIds(filterItems, statusFilter, query));');
    expect(run).toMatch(/\{TC_STATUS_FILTERS\.map\(\(f\) => \(\s*<Chip\s+key=\{f\}\s+label=\{t\(`sc\.run\.filter\.\$\{f\}`, \{ n: counts\[f\] \}\)\}\s+selected=\{statusFilter === f\}\s+onPress=\{\(\) => setStatusFilter\(f\)\}/);
    expect(run).toContain('{visible.map(({ tc, index }, pos) => {');
    expect(run).toContain('index={index}');
  });

  it('daftar kosong: teks sc.run.filter.empty dan tombol Reset (Requirement 87.4)', () => {
    expect(run).toMatch(/\{testCases\.length > 0 && visible\.length === 0 \? \(\s*<EmptyState\s+body=\{t\('sc\.run\.filter\.empty'\)\}\s+action=\{<Button label=\{t\('sc\.run\.filter\.reset'\)\}[^>]*onPress=\{resetFilter\} \/>\}/);
    expect(run).toMatch(/function resetFilter\(\) \{\s*setStatusFilter\('all'\);\s*setQuery\(''\);\s*\}/);
  });

  it('Kirim Semua tetap memakai semua TC, bukan daftar terfilter (Requirement 87.6)', () => {
    const targets = run.slice(run.indexOf('function currentSendAllNos'), run.indexOf('function openSendAllConfirm'));
    expect(targets).toContain('testCases,');
    expect(targets).not.toMatch(/visible|filterTestCaseIds/);
  });

  it('Done: konfirmasi lewat dialog aplikasi (Requirement 75.10)', () => {
    expect(run).toContain('const { confirm: confirmComplete, dialog: completeDialog } = useConfirmDialog();');
    expect(run).toMatch(
      /confirmComplete\(\{\s*title: t\('ws\.complete\.title'\),\s*message: t\('ws\.complete\.partial', \{ n: progress\.total - progress\.pass - progress\.fail \}\),\s*confirmLabel: t\('ws\.complete\.button'\),\s*cancelLabel: t\('common\.cancel'\),\s*onConfirm: doComplete,\s*\}\)/,
    );
    expect(run).toContain('{completeDialog}');
    // Alert.alert hanya tersisa untuk pop-up keluar yang tidak dapat ditutup (Phase 9 Requirement 105).
    expect(run.match(/Alert\.alert\(/g)).toHaveLength(1);
    expect(run.slice(run.indexOf('Alert.alert('))).toMatch(/^Alert\.alert\(\s*t\('sc\.leave\.title'\)/);
  });
});
