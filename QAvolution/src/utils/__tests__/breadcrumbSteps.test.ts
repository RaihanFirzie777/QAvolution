import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import type { ProjectStatus } from '../../types/scenario';
import * as fs from 'fs';
import * as path from 'path';
import { projectStatusKey } from '../breadcrumbSteps';

const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const statusArb = fc.constantFrom<ProjectStatus>(...STATUSES);

describe('projectStatusKey', () => {
  it('memetakan status project ke kelompok Workspace', () => {
    expect(projectStatusKey('Draft')).toBe('ws.status.draft');
    expect(projectStatusKey('Approved')).toBe('ws.status.inProgress');
    expect(projectStatusKey('Completed')).toBe('ws.status.done');
  });

  it('property: kunci status ada dan tidak kosong di id dan en', () => {
    // Feature: phase9-workspace-defect-tracker, Requirement 65
    // **Validates: Requirements 65.1**
    fc.assert(
      fc.property(statusArb, (status) => {
        const key = projectStatusKey(status);
        for (const lang of ['id', 'en'] as const) {
          const value = (DICT[lang] as Record<string, string>)[key];
          expect(typeof value).toBe('string');
          expect(value.trim().length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// Phase 13 Part 2 (Requirement 82.1): breadcrumb Detail project dihapus beserta penyusun langkahnya.
describe('breadcrumb Detail project dihapus', () => {
  it('projectBreadcrumbSteps tidak diekspor lagi dan Detail project tanpa Breadcrumb', () => {
    const mod = jest.requireActual('../breadcrumbSteps') as Record<string, unknown>;
    expect(mod.projectBreadcrumbSteps).toBeUndefined();
    const detail = fs.readFileSync(path.join(__dirname, '..', '..', 'screens', 'ProjectDetailScreen.tsx'), 'utf8');
    expect(detail).not.toMatch(/Breadcrumb/);
  });
});

// Phase 13 Draft Redesign (Requirement 95.1): layar Review dihapus, jadi breadcrumb terakhir ikut dihapus.
describe('breadcrumb Review dihapus', () => {
  it('reviewBreadcrumbSteps tidak diekspor, komponen Breadcrumb dan layar Review tidak ada', () => {
    const mod = jest.requireActual('../breadcrumbSteps') as Record<string, unknown>;
    expect(mod.reviewBreadcrumbSteps).toBeUndefined();
    const src = path.join(__dirname, '..', '..');
    expect(fs.existsSync(path.join(src, 'components', 'Breadcrumb.tsx'))).toBe(false);
    expect(fs.existsSync(path.join(src, 'screens', 'scenario', 'ScenarioReviewScreen.tsx'))).toBe(false);
    const editor = fs.readFileSync(path.join(src, 'screens', 'scenario', 'ScenarioEditorScreen.tsx'), 'utf8');
    expect(editor).not.toMatch(/Breadcrumb/);
  });
});
