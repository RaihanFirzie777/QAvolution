// Phase 11 task 13.1: baris "Jira Test Set" disembunyikan untuk project tertaut. Tes berbasis sumber.
// Validates: Requirements 11.1, 11.2
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const detail = read('screens/ProjectDetailScreen.tsx');

describe('ScenarioRunScreen: baris Jira Test Set untuk project tertaut', () => {
  it('memakai fungsi murni showJiraTestSetRow', () => {
    expect(run).toMatch(/showJiraTestSetRow,?\s*\n?\s*\}?\s*from '\.\.\/\.\.\/store\/scenarioJira'/);
    expect(run).toMatch(/const showJiraRow = showJiraTestSetRow\(project\)/);
  });

  it('Field jiraRow, tombol buka Test Set, dan tombol buat berada di dalam kondisi showJiraRow', () => {
    const start = run.indexOf('{showJiraRow ? (');
    expect(start).toBeGreaterThan(-1);
    const end = run.indexOf('</Card>', start);
    const block = run.slice(start, end);
    expect(block).toMatch(/<Field label=\{t\('sc\.run\.jiraRow'\)\}>/);
    expect(block).toMatch(/sc\.run\.openTestSet/);
    expect(block).toMatch(/sc\.run\.jiraCreate/);
    // Tidak ada render label jiraRow di luar blok kondisi.
    const outside = run.slice(0, start) + run.slice(end);
    expect(outside).not.toMatch(/<Field label=\{t\('sc\.run\.jiraRow'\)\}>/);
    expect(outside).not.toMatch(/label=\{t\('sc\.run\.jiraCreate'\)\}/);
  });
});

describe('ProjectDetailScreen: tanpa baris Jira Test Set', () => {
  it('hanya menampilkan key Jira Test per TC, tidak ada field Test Set', () => {
    expect(detail).toMatch(/jiraTestKeyOf=\{\(id\) => jiraTestLabel\(project, id\)\}/);
    expect(detail).not.toMatch(/sc\.run\.jiraRow/);
    expect(detail).not.toMatch(/jiraTestSetRowState/);
  });
});
