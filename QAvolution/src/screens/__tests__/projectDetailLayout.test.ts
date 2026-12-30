// Phase 13: urutan blok Detail Project (Requirement 73.1, 73.11, 80.2). Tes sumber.
// Phase 13 Part 2 (Requirement 82 sampai 85): tanpa breadcrumb, ⋮ di header, tombol Continue tunggal, chip, lalu
// Recent Activity (In Progress) atau kartu Test Cases (Completed).
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..');
const detail = fs.readFileSync(path.join(SRC, 'screens/ProjectDetailScreen.tsx'), 'utf8');
/** Isi JSX layar utama (setelah return awal project tidak ditemukan). */
const body = detail.slice(detail.indexOf('title={project.title.trim()}'));

function expectOrder(src: string, markers: string[]) {
  const idx = markers.map((m) => src.indexOf(m));
  markers.forEach((m, i) => {
    if (idx[i] < 0) throw new Error(`penanda tidak ditemukan: ${m}`);
  });
  expect([...idx].sort((a, b) => a - b)).toEqual(idx);
}

describe('ProjectDetailScreen: urutan blok', () => {
  it('⋮ di header, Tag, SharedSyncBar, lalu Kartu_Ringkasan_Run; tanpa breadcrumb (Requirement 82.1, 82.2)', () => {
    expectOrder(body, [
      '<CoachTarget id="pd.more">',
      '<Tag label={statusLabel} tone={STATUS_TONE[project.status]} />',
      '<SharedSyncBar',
      '<CoachTarget id="pd.summary">',
    ]);
    expect(detail).not.toMatch(/Breadcrumb|projectBreadcrumbSteps/);
    expect(body).toMatch(/right=\{\s*<CoachTarget id="pd\.more">\s*<IconButton icon="ellipsis-vertical" label=\{t\('pd\.more'\)\} onPress=\{\(\) => setActionsOpen\(true\)\} \/>/);
  });

  it('Tag status memakai tone per status dan label Completed sendiri (Requirement 82.3)', () => {
    expect(detail).toMatch(/Draft: 'neutral',\s*Approved: 'warn',\s*Completed: 'ok',/);
    expect(detail).toContain("project.status === 'Completed' ? t('pd.status.completed') : t(projectStatusKey(project.status))");
  });

  it('tanpa Run_Terbaru menampilkan ws.tc.none di posisi kartu', () => {
    expect(body).toMatch(/<\/CoachTarget>\s*\) : \(\s*<Txt variant="small">\{t\('ws\.tc\.none'\)\}<\/Txt>\s*\)\}/);
  });

  it('urutan lengkap: ringkasan, Continue, chip, permintaan hapus, aktivitas', () => {
    expectOrder(body, [
      '<CoachTarget id="pd.summary">',
      '<CoachTarget id="pd.continue">',
      '<CoachTarget id="pd.chips">',
      '<DeleteRequestCard',
      '<CoachTarget id="pd.activity">',
      '</Content>',
    ]);
    expect(detail).not.toMatch(/<CoachTarget id="pd\.(jira|collab|delete)">/);
  });

  it('Recent Activity untuk In Progress, kartu Test Cases untuk Completed (Requirement 85.1, 85.7)', () => {
    expect(body).toMatch(
      /\{project\.status === 'Approved' \? \(\s*<CoachTarget id="pd\.activity">\s*<RecentActivityList items=\{activity\} now=\{new Date\(\)\} onOpen=\{\(tcId\) => openRunAt\(tcId\)\} \/>/,
    );
    expect(body).toMatch(/\) : project\.status === 'Completed' && testRows\.length > 0 \? \(\s*<CoachTarget id="pd\.activity">\s*<TestCasesCard/);
    expect(detail).toContain('const activity = recentActivity(testCases, savedResults, 3);');
    expect(detail).toContain("const openRunAt = (tcId?: string) => onContinue?.(projectId, 'run', tcId);");
    expect(body).toContain('onViewAll={() => openRunAt()}');
  });

  it('tombol Continue tunggal tepat setelah Kartu_Ringkasan_Run; tombol lama dihapus (Requirement 82.5)', () => {
    expectOrder(body, ['<CoachTarget id="pd.summary">', '<CoachTarget id="pd.continue">', '<CoachTarget id="pd.chips">']);
    expect(body).not.toContain("label={t('ws.complete.button')}");
    expect(body).toMatch(
      /\{continueStep !== null && onContinue \? \(\s*<CoachTarget id="pd\.continue">\s*<Button\s*variant="primary"\s*label=\{t\(continueStep === 'run' \? 'sc\.draft\.continueTesting' : 'sc\.draft\.continue'\)\}\s*onPress=\{\(\) => onContinue\(projectId, continueStep\)\}/,
    );
    expect(detail).not.toMatch(/<ShareProjectButton|<CoachTarget id="pd\.(preview|share)">/);
    expect(detail).not.toMatch(/ContinueSplitButton|continueButtonMode|onMore=|pd\.continue\.more/);
  });

  it('Sheet_Aksi_Proyek, sheet chip, dan dialog dirender di luar Content; state sebelum return bersyarat', () => {
    const content = detail.indexOf('</Content>');
    for (const marker of ['<ProjectActionsSheet', '<JiraTaskSheet', '<JiraTestSetSheet', '<CollaboratorsSheet', '{completeDialog}', '{share.dialog}']) {
      expect(detail.indexOf(marker)).toBeGreaterThan(content);
    }
    const guard = detail.indexOf('if (previewOpen) {');
    for (const decl of [
      'const [actionsOpen, setActionsOpen] = useState(false);',
      'const [jiraSheetOpen, setJiraSheetOpen] = useState(false);',
      'const [setSheetOpen, setSetSheetOpen] = useState(false);',
      'const [collabOpen, setCollabOpen] = useState(false);',
    ]) {
      expect(detail.indexOf(decl)).toBeGreaterThan(-1);
      expect(detail.indexOf(decl)).toBeLessThan(guard);
    }
    expect(detail).toContain('onDone={completeProject}');
    expect(detail).toContain('states={actionStates}');
    expect(detail).toContain('onDelete={requestDelete}');
  });

  it('Mark as done memakai dialog aplikasi, tanpa Alert (Requirement 75.9, 75.11)', () => {
    expect(detail).not.toMatch(/\bAlert\b/);
    expect(detail).toContain('const { confirm: confirmComplete, dialog: completeDialog } = useConfirmDialog();');
    expect(detail).toMatch(
      /confirmComplete\(\{\s*title: t\('ws\.complete\.title'\),\s*message: t\('ws\.complete\.partial', \{ n: progress\.total - progress\.pass - progress\.fail \}\),\s*confirmLabel: t\('ws\.complete\.button'\),\s*cancelLabel: t\('common\.cancel'\),\s*onConfirm: finish,\s*\}\)/,
    );
  });

  it('tidak ada RunCard atau daftar TC lama', () => {
    expect(detail).not.toMatch(/\bRunCard\b|RunTcList|TcDropdown/);
  });
});
