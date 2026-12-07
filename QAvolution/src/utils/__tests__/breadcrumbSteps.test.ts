import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import type { ProjectStatus } from '../../types/scenario';
import { projectBreadcrumbSteps, projectStatusKey, reviewBreadcrumbSteps } from '../breadcrumbSteps';

const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const statusArb = fc.constantFrom<ProjectStatus>(...STATUSES);
const textArb = fc.string({ minLength: 1, maxLength: 30 });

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

describe('projectBreadcrumbSteps', () => {
  it('menyusun Workspace > status > nama project dengan dua langkah yang bisa ditekan', () => {
    const onBack = () => {};
    const steps = projectBreadcrumbSteps({
      workspaceLabel: 'Workspace',
      statusLabel: 'Dalam proses',
      title: 'Transfer BRImo',
      onBack,
    });
    expect(steps.map((s) => s.label)).toEqual(['Workspace', 'Dalam proses', 'Transfer BRImo']);
    expect(steps[0].onPress).toBe(onBack);
    expect(steps[1].onPress).toBe(onBack);
    expect(steps[2].onPress).toBeUndefined();
  });

  it('tanpa onBack tidak ada langkah yang bisa ditekan', () => {
    const steps = projectBreadcrumbSteps({ workspaceLabel: 'Workspace', statusLabel: 'Draft', title: 'P' });
    expect(steps.every((s) => s.onPress === undefined)).toBe(true);
  });

  it('property: selalu tiga langkah, judul di akhir tanpa aksi, dua langkah pertama memakai onBack', () => {
    // Feature: phase9-workspace-defect-tracker, Requirement 65
    // **Validates: Requirements 65.1, 65.2**
    fc.assert(
      fc.property(textArb, textArb, textArb, fc.boolean(), (ws, st, title, hasBack) => {
        const onBack = hasBack ? () => {} : undefined;
        const steps = projectBreadcrumbSteps({ workspaceLabel: ws, statusLabel: st, title, onBack });
        expect(steps).toHaveLength(3);
        expect(steps.map((s) => s.label)).toEqual([ws, st, title]);
        expect(steps[0].onPress).toBe(onBack);
        expect(steps[1].onPress).toBe(onBack);
        expect(steps[2].onPress).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });
});

describe('reviewBreadcrumbSteps', () => {
  it('Halaman Review > Draft, Draft memanggil onBack', () => {
    const onBack = () => {};
    const steps = reviewBreadcrumbSteps({ reviewLabel: 'Halaman Review', draftLabel: 'Draft', onBack });
    expect(steps.map((s) => s.label)).toEqual(['Halaman Review', 'Draft']);
    expect(steps[0].onPress).toBeUndefined();
    expect(steps[1].onPress).toBe(onBack);
  });

  it('tanpa onBack langkah Draft hanya teks', () => {
    const steps = reviewBreadcrumbSteps({ reviewLabel: 'Review page', draftLabel: 'Draft' });
    expect(steps[1].onPress).toBeUndefined();
  });
});
