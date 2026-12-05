import { resumeOpensDetail, runBackTarget } from '../scenarioBack';

describe('resumeOpensDetail', () => {
  // Requirement 70.1: resume Draft dari Dashboard membuka Detail project seperti Workspace > Draft
  it('Draft (step editor) dibuka di Detail project', () => {
    expect(resumeOpensDetail('editor')).toBe(true);
  });

  // Approved tetap membuka alur run (jalur tidak berubah)
  it('Approved (step run) tetap membuka alur run', () => {
    expect(resumeOpensDetail('run')).toBe(false);
  });
});

describe('runBackTarget', () => {
  // Feature: phase9-workspace-defect-tracker, Requirement 67.1: back setelah generate ke Dashboard
  it('run setelah generate kembali ke Dashboard pada tap pertama', () => {
    expect(runBackTarget(true)).toBe('dashboard');
  });

  // Requirement 44.4 / 65.1: Continue testing kembali ke Detail project
  it('run dari Detail project (bukan generate) kembali ke Detail project', () => {
    expect(runBackTarget(false)).toBe('projectDetail');
  });
});
