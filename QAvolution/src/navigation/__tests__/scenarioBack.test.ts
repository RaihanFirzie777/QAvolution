import * as scenarioBack from '../scenarioBack';
import { runBackTarget } from '../scenarioBack';

import fc from 'fast-check';

describe('runBackTarget', () => {
  // Feature: phase9-workspace-defect-tracker, Requirement 67.1, 116.4: back setelah generate ke Dashboard
  it('run setelah generate kembali ke Dashboard pada tap pertama', () => {
    expect(runBackTarget({ fromGenerate: true })).toBe('dashboard');
  });

  // Requirement 44.4 / 65.1 / 116.3: Continue testing kembali ke Detail project
  it('run dari Detail project atau Workspace kembali ke Detail project', () => {
    expect(runBackTarget({})).toBe('projectDetail');
    expect(runBackTarget({ fromGenerate: false })).toBe('projectDetail');
    expect(runBackTarget({ from: 'workspace' })).toBe('projectDetail');
  });

  // Requirement 116.2: asal Dashboard menutup alur ke Dashboard
  it('run dari My scenarios di Dashboard kembali ke Dashboard', () => {
    expect(runBackTarget({ from: 'dashboard' })).toBe('dashboard');
  });

  // Validates: Requirements 116.2, 116.3, 116.4
  it('properti: Dashboard hanya bila fromGenerate atau asal dashboard', () => {
    fc.assert(
      fc.property(
        fc.option(fc.boolean(), { nil: undefined }),
        fc.constantFrom<'workspace' | 'dashboard' | undefined>('workspace', 'dashboard', undefined),
        (fromGenerate, from) => {
          const expected = fromGenerate === true || from === 'dashboard' ? 'dashboard' : 'projectDetail';
          expect(runBackTarget({ fromGenerate, from })).toBe(expected);
        },
      ),
    );
  });
});

// Task 149.1: Draft dari Workspace langsung ke editor.
// Validates: Requirements 110.1, 110.5, 110.6
import * as fs from 'fs';
import * as path from 'path';
import { workspaceOpenTarget } from '../scenarioBack';

describe('workspaceOpenTarget', () => {
  it('Draft membuka editor', () => {
    expect(workspaceOpenTarget({ status: 'Draft' })).toBe('editor');
  });
  it('Approved dan Completed membuka Detail project', () => {
    expect(workspaceOpenTarget({ status: 'Approved' })).toBe('detail');
    expect(workspaceOpenTarget({ status: 'Completed' })).toBe('detail');
  });
});

describe('MainTabNavigator (berbasis sumber)', () => {
  const nav = fs.readFileSync(path.resolve(__dirname, '..', 'MainTabNavigator.tsx'), 'utf8');
  it('memakai workspaceOpenTarget untuk onOpenProject Workspace', () => {
    expect(nav).toMatch(/workspaceOpenTarget\(project\) === 'editor'/);
    expect(nav).toMatch(/onOpenProject=\{openWorkspaceProject\}/);
  });
  it('membuka editor dengan asal workspace dan menutupnya ke tab Workspace', () => {
    expect(nav).toMatch(/step: 'editor', projectId, from: 'workspace'/);
    expect(nav).toMatch(/flow\.from === 'workspace' \? 'workspace' : tab/);
  });
  // Requirement 16: tanpa riwayat tab; tutup alur kembali ke tab asal alur.
  it('onClose tidak selalu ke Dashboard dan navigator tidak memakai riwayat tab', () => {
    const start = nav.indexOf('onClose={');
    const block = nav.slice(start, nav.indexOf('onOpenProject={(projectId)', start));
    expect(block).not.toMatch(/'dashboard'/);
    expect(nav).not.toMatch(/goTab|goPreviousTab|tabHistory/);
  });
});

// Task 150.1: Draft dari My scenarios langsung ke editor, back ke Dashboard.
// Validates: Requirements 110.7, 110.8, 110.9
describe('onResumeScenario Dashboard (berbasis sumber)', () => {
  const nav = fs.readFileSync(path.resolve(__dirname, '..', 'MainTabNavigator.tsx'), 'utf8');
  const start = nav.indexOf('onResumeScenario={');
  const block = nav.slice(start, nav.indexOf('\n', nav.indexOf('changeFlow(', start)));
  // Validates: Requirements 116.1
  it('mengisi from dashboard hanya untuk step run; step lain tanpa from', () => {
    expect(start).toBeGreaterThan(-1);
    expect(block).toMatch(/step === 'run' \? \{ step, projectId, from: 'dashboard' \} : \{ step, projectId \}/);
    expect(block).not.toMatch(/from: 'workspace'/);
  });
  it('tidak membuka Detail project atau tab Workspace', () => {
    expect(block).not.toMatch(/setViewingProjectId/);
    expect(block).not.toMatch(/setTab\('workspace'\)/);
  });
  it('resumeOpensDetail tidak lagi diekspor atau dipakai', () => {
    expect((scenarioBack as Record<string, unknown>).resumeOpensDetail).toBeUndefined();
    expect(nav).not.toMatch(/resumeOpensDetail/);
  });
  it('workspaceOpenTarget tetap diekspor', () => {
    expect(typeof scenarioBack.workspaceOpenTarget).toBe('function');
  });
});
