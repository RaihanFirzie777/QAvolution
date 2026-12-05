import fc from 'fast-check';

import { tabBackTarget, type TabKey } from '../tabBack';

const TABS: TabKey[] = ['dashboard', 'workspace', 'history', 'profil'];

describe('tabBackTarget', () => {
  it('dashboard tidak punya tujuan back', () => {
    expect(tabBackTarget('dashboard')).toBeNull();
  });

  it.each(['workspace', 'history', 'profil'] as TabKey[])('%s kembali ke dashboard', (tab) => {
    expect(tabBackTarget(tab)).toBe('dashboard');
  });

  // Feature: phase9-workspace-defect-tracker, Property 4: tujuan back layar tab
  // **Validates: Requirements 4.2, 4.3**
  it('Property 4: null hanya untuk dashboard, selain itu dashboard', () => {
    fc.assert(
      fc.property(fc.constantFrom(...TABS), (tab) => {
        const target = tabBackTarget(tab);
        if (tab === 'dashboard') return target === null;
        return target === 'dashboard';
      }),
      { numRuns: 100 },
    );
  });
});
