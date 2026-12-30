import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import { projectActionStates } from '../projectActions';
import type { ProjectStatus } from '../../types/scenario';
import type { ShareRole } from '../shareProject';

// Phase 13 task 70.2 dan Phase 13 Part 2 task 81.1: Status_Aksi Sheet_Aksi_Proyek (Requirement 75, 84).

const STATUSES: ProjectStatus[] = ['Draft', 'Approved', 'Completed'];
const ROLES: ShareRole[] = ['creator', 'linked', 'none'];

/** Model referensi alasan Share (ditulis ulang di tes). */
function expectedShareReason(role: ShareRole, hasSession: boolean): string | null {
  if (role === 'creator' && hasSession) return null;
  if (role === 'linked') return 'sc.share.creatorOnly';
  if (role === 'none') return 'sc.share.disabledHint';
  return 'hist.noSession';
}

describe('projectActionStates', () => {
  // Feature: phase13-finalized-project-2, Property 4: Status_Aksi sesuai aturan
  // **Validates: Requirements 75.4, 75.5, 75.6, 84.2, 84.3**
  it('Property 4: enabled dan alasan setiap aksi sesuai tabel aturan; aktif tanpa alasan', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STATUSES),
        fc.integer({ min: -3, max: 60 }),
        fc.constantFrom(...ROLES),
        fc.boolean(),
        fc.boolean(),
        (status, testCaseCount, shareRole, hasSession, locked) => {
          const r = projectActionStates({ status, testCaseCount, shareRole, hasSession, locked });
          expect(r.done).toEqual(
            status === 'Approved' ? { enabled: true, reasonKey: null } : { enabled: false, reasonKey: 'pd.actions.done.disabled' },
          );
          expect(r.preview).toEqual(
            testCaseCount > 0
              ? { enabled: true, reasonKey: null }
              : { enabled: false, reasonKey: 'pd.actions.preview.disabled' },
          );
          const shareReason = expectedShareReason(shareRole, hasSession);
          expect(r.share).toEqual({ enabled: shareReason === null, reasonKey: shareReason });
          expect(r.delete).toEqual(
            locked ? { enabled: false, reasonKey: 'pd.actions.delete.locked' } : { enabled: true, reasonKey: null },
          );
        },
      ),
      { numRuns: 300 },
    );
  });

  it('contoh: Pembuat tanpa session nonaktif dengan alasan hist.noSession', () => {
    const r = projectActionStates({ status: 'Completed', testCaseCount: 0, shareRole: 'creator', hasSession: false, locked: false });
    expect(r.share).toEqual({ enabled: false, reasonKey: 'hist.noSession' });
    expect(r.done).toEqual({ enabled: false, reasonKey: 'pd.actions.done.disabled' });
    expect(r.delete.enabled).toBe(true);
  });
});

describe('kemurnian', () => {
  it('Tes_Sumber: projectActions.ts murni (tanpa React, modul native, dan jaringan)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'projectActions.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react'/);
    expect(src).not.toContain('react-native');
    expect(src).not.toContain('fetch(');
  });
});
