// Phase 10 Part 3 (revisi, task 17.1): tes sumber ringan AssigneePicker dan teks form Buat Tiket Temuan
// (Requirement 17.1, 17.7, 17.8), mengikuti pola tes komponen yang ada.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectTicket';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const keysIn = (text: string) => [...text.matchAll(/t\('(defect\.ticket\.[^']+)'/g)].map((m) => m[1]);

describe('AssigneePicker', () => {
  const src = read('components/defect/AssigneePicker.tsx');

  it('uses searchGate and SEARCH_DEBOUNCE_MS, and a request token for stale responses', () => {
    expect(src).toMatch(/searchGate\(query\)/);
    expect(src).toContain('SEARCH_DEBOUNCE_MS');
    expect(src).toMatch(/token === tokenRef\.current/);
    expect(src).toMatch(/clearTimeout\(timer\)/);
  });

  it('never calls the client without a null guard', () => {
    expect(src).toMatch(/client === null/);
    const calls = [...src.matchAll(/client\s*\.searchUsers/g)];
    expect(calls.length).toBe(1);
    expect(src.indexOf('client === null')).toBeLessThan(calls[0].index ?? -1);
  });

  it('Assignee is required: no optional label or hint, shows the required note when empty (Req 28)', () => {
    expect(src).not.toMatch(/assignee\.optional|assignee\.hint/);
    expect(src).toMatch(/t\('defect\.ticket\.assignee\.required'\)/);
    expect(src).toMatch(/onChange\(null\)/);
    expect(src).toMatch(/t\('defect\.ticket\.assignee\.min'\)/);
    for (const lang of ['id', 'en'] as const) {
      expect(DICT[lang]['defect.ticket.assignee.label']).toBe('Assignee (PN)');
      expect(DICT[lang]['defect.ticket.assignee.optional']).toBeUndefined();
      expect(DICT[lang]['defect.ticket.assignee.hint']).toBeUndefined();
      for (const [k, v] of Object.entries(DICT[lang])) {
        if (k.startsWith('defect.ticket.assignee.')) expect(v).not.toMatch(/optional|opsional|boleh dikosongkan|leave it empty/i);
      }
    }
    expect(DICT.id['defect.ticket.assignee.min']).toBe('Ketik minimal 3 karakter');
  });

  it('every t() key exists in id and en', () => {
    const keys = keysIn(src);
    expect(keys.length).toBeGreaterThan(5);
    for (const k of keys) {
      expect(DICT.id[k]).toBeTruthy();
      expect(DICT.en[k]).toBeTruthy();
    }
  });
});

describe('defectTicket locale', () => {
  it('id and en have identical keys, all prefixed defect.ticket.', () => {
    const id = Object.keys(locale.id).sort();
    const en = Object.keys(locale.en).sort();
    expect(id).toEqual(en);
    for (const k of id) expect(k.startsWith('defect.ticket.')).toBe(true);
  });

  it('is registered and has the texts of Requirement 17', () => {
    expect(DICT.id['defect.ticket.title']).toBe('Buat Tiket Temuan');
    expect(DICT.en['defect.ticket.title']).toBe('Create Defect Ticket');
    expect(DICT.id['defect.ticket.assignee.empty']).toBe('PN tidak ditemukan di Jira');
    expect(DICT.id['defect.ticket.assignee.min']).toBe('Ketik minimal 3 karakter');
    expect(DICT.id['defect.ticket.config.loading']).toBe('Memuat konfigurasi Jira...');
    expect(DICT.id['defect.ticket.sit.valid']).toBe('Jira Task: {key} · {title}');
    // Phase 12 Part 2 (task 55.3): tombol halaman diganti item Manual di FAB Defect (defect.page.create dihapus).
    expect(DICT.id['defect.fab.manual']).toBe('Manual');
    expect(DICT.en['defect.fab.manual']).toBe('Manual');
    expect(DICT.id['defect.page.create']).toBeUndefined();
  });
});
