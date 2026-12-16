// Phase 10 Part 3 (revisi) task 22.4. **Validates: Requirements 19.6, 19.7, 19.8, 19.9**
import fc from 'fast-check';
import { DICT } from '../../i18n/locales';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import { deleteConfirmParams, deleteErrorKey, ticketActionsDisabled } from '../defectTicketActions';

const http = (status: number) => ({ kind: 'http' as const, status, duplicateTitle: false });

describe('deleteConfirmParams', () => {
  it('carries key and title, and uses - for an empty title', () => {
    expect(deleteConfirmParams({ key: 'BRIMO25-1', summary: ' Tombol rusak ' })).toEqual({
      key: 'BRIMO25-1',
      title: 'Tombol rusak',
    });
    expect(deleteConfirmParams({ key: 'BRIMO25-1', summary: '  ' }).title).toBe('-');
  });

  it('the confirmation text contains key, title and the irreversible warning (id and en)', () => {
    const p = deleteConfirmParams({ key: 'BRIMO25-7', summary: 'Judul X' });
    for (const lang of ['id', 'en'] as const) {
      const msg = DICT[lang]['defect.table.delete.message']
        .replace('{key}', p.key)
        .replace('{title}', p.title);
      expect(msg).toContain('BRIMO25-7');
      expect(msg).toContain('Judul X');
    }
    expect(DICT.id['defect.table.delete.message']).toContain('Penghapusan di Jira tidak dapat dibatalkan');
  });
});

describe('deleteErrorKey', () => {
  it('maps causes to i18n keys', () => {
    expect(deleteErrorKey(http(403), `HTTP 403: ${JIRA_CLIENT_MESSAGES.forbiddenDelete}`)).toBe(
      'defect.table.delete.error.forbidden',
    );
    expect(deleteErrorKey(http(401), JIRA_CLIENT_MESSAGES.patMissing)).toBe('defect.table.delete.error.patMissing');
    expect(deleteErrorKey(http(401))).toBe('defect.table.delete.error.pat');
    expect(deleteErrorKey(http(404))).toBe('defect.table.delete.error.notFound');
    expect(deleteErrorKey({ kind: 'network' })).toBe('defect.table.delete.error.network');
    expect(deleteErrorKey({ kind: 'timeout' })).toBe('defect.table.delete.error.network');
    expect(deleteErrorKey(http(500))).toBe('defect.table.delete.error.generic');
    expect(deleteErrorKey({ kind: 'bad_response' })).toBe('defect.table.delete.error.generic');
  });

  it('every returned key exists in id and en', () => {
    const errors = [http(401), http(403), http(404), http(500), { kind: 'network' as const }, { kind: 'bad_response' as const }];
    for (const e of errors) {
      const k = deleteErrorKey(e);
      expect(typeof DICT.id[k]).toBe('string');
      expect(typeof DICT.en[k]).toBe('string');
    }
  });

  it('property: always returns a known key', () => {
    fc.assert(
      fc.property(fc.integer({ min: 100, max: 599 }), fc.string(), (status, message) => {
        const k = deleteErrorKey(http(status), message);
        expect(DICT.id[k]).toBeTruthy();
        expect(DICT.en[k]).toBeTruthy();
      }),
    );
  });
});

describe('ticketActionsDisabled', () => {
  it('is disabled without a PAT (or while reading it) and while deleting', () => {
    expect(ticketActionsDisabled(true, false)).toBe(false);
    expect(ticketActionsDisabled(false, false)).toBe(true);
    expect(ticketActionsDisabled(null, false)).toBe(true);
    expect(ticketActionsDisabled(true, true)).toBe(true);
  });
});
