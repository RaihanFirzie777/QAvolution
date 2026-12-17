// src/store/__tests__/runLinkActions.test.ts
// Task 138.2: penentu ikon salin dan tombol Done di layar run (Requirement 102).

import { canShowCopyIcon, canShowRunDoneButton, testSetLinkFor } from '../scenarioJira';

describe('canShowCopyIcon', () => {
  it('tampil untuk link http(s) penuh', () => {
    expect(canShowCopyIcon('https://confluence.bri.co.id/pages/viewpage.action?pageId=1')).toBe(true);
    expect(canShowCopyIcon(testSetLinkFor({ jiraTestSetKey: 'SQABRIMO26-9001' }))).toBe(true);
  });

  it('tidak tampil untuk kosong, null, atau teks status', () => {
    expect(canShowCopyIcon('')).toBe(false);
    expect(canShowCopyIcon('   ')).toBe(false);
    expect(canShowCopyIcon(null)).toBe(false);
    expect(canShowCopyIcon(undefined)).toBe(false);
    expect(canShowCopyIcon('Belum dibuat')).toBe(false);
    expect(canShowCopyIcon('Jira Xray Epic belum diisi')).toBe(false);
  });
});

describe('canShowRunDoneButton', () => {
  it('hanya tampil untuk project Approved', () => {
    expect(canShowRunDoneButton('Approved')).toBe(true);
    expect(canShowRunDoneButton('Completed')).toBe(false);
    expect(canShowRunDoneButton('Draft')).toBe(false);
    expect(canShowRunDoneButton(undefined)).toBe(false);
  });
});
