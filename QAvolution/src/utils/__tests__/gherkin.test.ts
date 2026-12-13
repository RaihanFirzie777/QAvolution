import { GHERKIN_LANGUAGE, toGherkin } from '../gherkin';

describe('toGherkin', () => {
  it('default language is en', () => {
    expect(GHERKIN_LANGUAGE).toBe('en');
  });

  it('uses Given, When, And, then Then in order', () => {
    expect(toGherkin({ steps: ['a', 'b', 'c', 'd'], expectedResult: 'ok', title: 't' })).toBe(
      'Given a\nWhen b\nAnd c\nAnd d\nThen ok',
    );
  });

  it('strips numbering and bullets and skips blank lines', () => {
    const steps = ['1. Buka', '  2) Isi  ', '', '   ', '- Klik', '* Tunggu', '• Selesai'];
    expect(toGherkin({ steps, expectedResult: '', title: 't' })).toBe(
      'Given Buka\nWhen Isi\nAnd Klik\nAnd Tunggu\nAnd Selesai',
    );
  });

  it('accepts steps as a multi-line string', () => {
    expect(toGherkin({ steps: '1. a\n2. b', expectedResult: 'x', title: 't' })).toBe(
      'Given a\nWhen b\nThen x',
    );
  });

  it('uses Given <title> when there are no steps', () => {
    expect(toGherkin({ steps: [], expectedResult: '', title: 'Login' })).toBe('Given Login');
    expect(toGherkin({ steps: ['', ' '], expectedResult: 'ok', title: 'Login' })).toBe(
      'Given Login\nThen ok',
    );
  });

  it('uses Given test case when title is empty too', () => {
    expect(toGherkin({ steps: [], expectedResult: '', title: '  ' })).toBe('Given test case');
  });

  it('joins multi-line expected result into one Then line', () => {
    expect(toGherkin({ steps: ['a'], expectedResult: '- satu\n* dua\n\n3. tiga', title: 't' })).toBe(
      'Given a\nThen satu; dua; tiga',
    );
  });

  it('adds no Then without expected result', () => {
    expect(toGherkin({ steps: ['a', 'b'], expectedResult: '   ', title: 't' })).toBe('Given a\nWhen b');
  });

  it('uses id keywords for language id', () => {
    expect(toGherkin({ steps: ['a', 'b', 'c'], expectedResult: 'ok', title: 't' }, 'id')).toBe(
      'Diketahui a\nKetika b\nDan c\nMaka ok',
    );
  });
});
