import { formatDeviceInfo } from '../deviceInfo';
import { attachmentPlan, buildConfluenceStorageBody } from '../../utils/confluenceBody';
import type { EvidenceItem, ProjectRun } from '../../types/scenario';

describe('formatDeviceInfo', () => {
  it('joins phone, OS and app version', () => {
    expect(
      formatDeviceInfo({ manufacturer: 'Xiaomi', model: '2201117TY', osName: 'Android', osVersion: '13', appName: 'BRImo', appVersion: '2.98.0' }),
    ).toBe('Xiaomi 2201117TY · Android 13 · BRImo 2.98.0');
  });

  it('skips missing parts and does not repeat the manufacturer', () => {
    expect(formatDeviceInfo({ manufacturer: 'Apple', model: 'Apple iPhone 15', osName: 'iOS', osVersion: null })).toBe(
      'Apple iPhone 15 · iOS',
    );
    expect(formatDeviceInfo(undefined)).toBe('');
  });
});

describe('Confluence caption for evidence', () => {
  const base: EvidenceItem = {
    id: 'E1',
    testCaseId: 'TC1',
    type: 'image',
    uri: 'file:///d/evidence/E1.jpg',
    device: 'Huawei',
    capturedAt: '2026-01-01T00:00:00Z',
  };
  const run = (evidence: EvidenceItem[]): ProjectRun => ({
    id: 'R1',
    projectId: 'P1',
    title: 'Login',
    productId: 'brimo',
    finishedAt: '2026-01-01T00:00:00Z',
    confirmedAt: '2026-01-01T00:00:00Z',
    testerPersonalNumber: '1',
    testerDisplayName: null,
    results: [{ scenarioTestCaseId: 'TC1', result: 'Fail', evidence }],
    pass: 0,
    fail: 1,
    blocked: 0,
    total: 1,
    confluence: { status: 'not_sent' },
  });

  it('old evidence without device info has no caption (body unchanged)', () => {
    expect(attachmentPlan(run([base]))[0]).not.toHaveProperty('caption');
  });

  it('adds device info and the marked flag above the attachment', () => {
    const marked: EvidenceItem = {
      ...base,
      id: 'E2',
      deviceInfo: { manufacturer: 'Xiaomi', model: '2201117TY', osName: 'Android', osVersion: '13', appName: 'BRImo', appVersion: '2.98.0' },
      annotatedFrom: 'E1',
    };
    const plan = attachmentPlan(run([marked]));
    expect(plan[0].caption).toBe('Perangkat: Xiaomi 2201117TY · Android 13 · BRImo 2.98.0 (ditandai)');
    const body = buildConfluenceStorageBody({ run: run([marked]), testCases: [], deviceLabels: ['Huawei'] });
    expect(body).toContain('<p><em>Perangkat: Xiaomi 2201117TY · Android 13 · BRImo 2.98.0 (ditandai)</em></p><p><ac:image');
  });
});
