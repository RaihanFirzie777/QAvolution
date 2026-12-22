// Phase 10 task 49.1: tes sumber WorkspaceScreen (Requirement 49). Layar tidak dirender di Jest, jadi
// tes memastikan pemasangan tabel, filter, CalendarPicker, dan target coachmark lewat isi berkas.
import * as fs from 'fs';
import * as path from 'path';

const screen = fs.readFileSync(path.resolve(__dirname, '..', 'WorkspaceScreen.tsx'), 'utf8');

describe('WorkspaceScreen: satu tabel dengan pencarian', () => {
  it('memakai filterWorkspaceRows dan tidak lagi memakai tiga grup', () => {
    expect(screen).toContain('filterWorkspaceRows(');
    expect(screen).not.toContain('workspaceGroups');
    expect(screen).not.toContain('ws.group.');
  });

  it('memasang empat kolom, teks hitungan, keadaan kosong, dan Reset filter', () => {
    for (const key of ['ws.table.name', 'ws.table.status', 'ws.table.tc', 'ws.table.created']) {
      expect(screen).toContain(`t('${key}')`);
    }
    expect(screen).toContain("t('ws.showing'");
    expect(screen).toContain("t('ws.noMatch')");
    expect(screen).toContain("t('ws.resetFilters')");
  });

  it('memakai CalendarPicker untuk From dan To dan menampilkan galat rentang', () => {
    expect(screen).toContain('<CalendarPicker');
    expect(screen).toContain("'dateFrom'");
    expect(screen).toContain("'dateTo'");
    expect(screen).toContain('isDateRangeInvalid(');
    expect(screen).toContain("t('ws.filter.dateInvalid')");
  });

  it('ketukan baris memanggil onOpenProject dan target coach tetap ada', () => {
    expect(screen).toContain('onOpenProject?.(row.id)');
    expect(screen).toContain('<CoachTarget id="ws.summary">');
    expect(screen).toContain('<CoachTarget id="ws.projects"');
  });

  it('gulir horizontal hanya membungkus tabel', () => {
    expect(screen.match(/<ScrollView horizontal/g)?.length).toBe(1);
  });

  it('state pencarian tidak dipersistenkan', () => {
    expect(screen).not.toMatch(/AsyncStorage|SecureStore|dispatch\(/);
  });
});
