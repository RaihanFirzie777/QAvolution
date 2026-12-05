import { DICT } from '../locales';

// Phase 9 (Requirement 7.28): teks pemilih kalender tersedia di id dan en dengan jumlah kunci sama.
const CAL_KEYS = [
  'cal.dow.mon',
  'cal.dow.tue',
  'cal.dow.wed',
  'cal.dow.thu',
  'cal.dow.fri',
  'cal.dow.sat',
  'cal.dow.sun',
  'cal.select',
  'cal.prevMonth',
  'cal.nextMonth',
  'cal.today',
];

describe('calendar picker labels (Requirement 7.28)', () => {
  it.each(CAL_KEYS)('kunci %s ada dan tidak kosong di id dan en', (key) => {
    expect(DICT.id[key]).toBeTruthy();
    expect(DICT.en[key]).toBeTruthy();
    expect(DICT.id[key].trim()).not.toBe('');
    expect(DICT.en[key].trim()).not.toBe('');
  });

  it('jumlah kunci cal.* id sama dengan en', () => {
    const count = (d: Record<string, string>) => Object.keys(d).filter((k) => k.startsWith('cal.')).length;
    expect(count(DICT.id)).toBe(count(DICT.en));
  });

  it('jumlah seluruh kunci id sama dengan en', () => {
    expect(Object.keys(DICT.id).length).toBe(Object.keys(DICT.en).length);
  });
});
