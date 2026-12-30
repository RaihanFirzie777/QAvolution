// Phase 11 task 13.1: baris "Jira Test Set" disembunyikan untuk project tertaut. Tes berbasis sumber.
// Validates: Requirements 11.1, 11.2
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');

// Phase 13 (Requirement 79.1): baris Jira Test Set tidak lagi ada di halaman testing.
describe('ScenarioRunScreen: tanpa baris Jira Test Set', () => {
  it('tidak memuat field, tombol buka, maupun tombol buat Test Set', () => {
    expect(run).not.toMatch(/showJiraTestSetRow|jiraTestSetRowState|showJiraRow/);
    expect(run).not.toMatch(/sc\.run\.jiraRow|sc\.run\.openTestSet|sc\.run\.jiraCreate/);
  });
});

// Phase 13 task 74.2 (Requirement 76.5): Baris_Test_Set pindah ke Detail Project dan tetap disembunyikan untuk
// project tertaut lewat showJiraTestSetRow. Phase 13 Part 2 (Requirement 83.1, 83.3): chip Set dan sheet Test Set.
describe('ProjectDetailScreen: chip dan sheet Test Set, tersembunyi untuk project tertaut', () => {
  it('memakai jiraTestSetRowState dan showJiraTestSetRow; testSet null untuk project tertaut', () => {
    // Key Jira Test per TC tampil di layar run (daftar TC Detail sudah diganti Recent Activity).
    expect(run).toContain('jiraTestKey={jiraTestLabel(project, tc.id)}');
    expect(detail).not.toMatch(/jiraTestKeyOf|jiraTestLabel/);
    expect(detail).toContain('const jiraRow = jiraTestSetRowState(project, testCases);');
    expect(detail).toMatch(/const testSet = showJiraTestSetRow\(project\)\s*\?\s*\{ row: jiraRow,[\s\S]*?\}\s*:\s*null;/);
    expect(detail).toContain('testSet={testSet ? { key: testSet.key } : null}');
    expect(detail).toMatch(/\{testSet \? \(\s*<JiraTestSetSheet/);
    // Field Test Set lama tidak dipakai di Detail.
    expect(detail).not.toMatch(/sc\.run\.jiraRow/);
  });
});
