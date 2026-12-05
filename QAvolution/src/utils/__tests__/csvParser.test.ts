import { CSV_NOT_READABLE, parseCsv } from '../csvParser';

const NOT_READABLE_MESSAGE = 'File tidak dapat dibaca. Pastikan berkas adalah CSV.';

function rowsOf(text: string): string[][] {
  const r = parseCsv(text);
  if (!r.ok) throw new Error(`expected ok for ${JSON.stringify(text)}: ${r.message}`);
  return r.rows;
}

describe('parseCsv', () => {
  it('uses the Indonesian unreadable-file message', () => {
    expect(CSV_NOT_READABLE).toBe(NOT_READABLE_MESSAGE);
  });

  describe('BOM', () => {
    it('removes a leading U+FEFF byte order mark', () => {
      const rows = rowsOf('\uFEFFFunction,Test Scenario Desc\n1,2');
      expect(rows).toEqual([
        ['Function', 'Test Scenario Desc'],
        ['1', '2'],
      ]);
      expect(rows[0][0].startsWith('\uFEFF')).toBe(false);
    });

    it('treats a BOM-only input as empty', () => {
      expect(rowsOf('\uFEFF')).toEqual([]);
    });
  });

  describe('line endings', () => {
    const expected = [
      ['a', 'b'],
      ['1', '2'],
    ];

    it('accepts CRLF', () => {
      expect(rowsOf('a,b\r\n1,2\r\n')).toEqual(expected);
    });

    it('accepts LF', () => {
      expect(rowsOf('a,b\n1,2\n')).toEqual(expected);
    });

    it('accepts CR alone', () => {
      expect(rowsOf('a,b\r1,2\r')).toEqual(expected);
    });

    it('keeps the last row when the text has no trailing newline', () => {
      expect(rowsOf('a,b\r\n1,2')).toEqual(expected);
    });
  });

  describe('quoted fields', () => {
    it('keeps commas inside quotes', () => {
      expect(rowsOf('"a,b",c')).toEqual([['a,b', 'c']]);
    });

    it('turns a doubled quote into a single quote', () => {
      expect(rowsOf('"say ""hi""",x')).toEqual([['say "hi"', 'x']]);
    });

    it('keeps line breaks inside quotes, including CRLF', () => {
      expect(rowsOf('"line1\nline2",z\r\n')).toEqual([['line1\nline2', 'z']]);
      expect(rowsOf('"1. Buka\r\n2. Login",z')).toEqual([['1. Buka\r\n2. Login', 'z']]);
    });
  });

  describe('empty fields and rows', () => {
    it('keeps empty fields between commas', () => {
      expect(rowsOf('a,,c')).toEqual([['a', '', 'c']]);
    });

    it('keeps an empty quoted field', () => {
      expect(rowsOf('"",x')).toEqual([['', 'x']]);
    });

    it('keeps a row made only of several empty fields', () => {
      expect(rowsOf(',,\n')).toEqual([['', '', '']]);
      expect(rowsOf(',\n')).toEqual([['', '']]);
    });

    it('drops blank lines', () => {
      expect(rowsOf('a,b\n\n1,2\n\n')).toEqual([
        ['a', 'b'],
        ['1', '2'],
      ]);
      expect(rowsOf('\r\n\r\n')).toEqual([]);
    });

    it('returns no rows for empty input', () => {
      expect(rowsOf('')).toEqual([]);
    });

    it('drops a row that has exactly one empty field', () => {
      expect(rowsOf('a,b\n""\n1,2')).toEqual([
        ['a', 'b'],
        ['1', '2'],
      ]);
      expect(rowsOf('a\n\n')).toEqual([['a']]);
    });
  });

  describe('whitespace', () => {
    it('does not trim unquoted or quoted fields', () => {
      expect(rowsOf(' a , b \n')).toEqual([[' a ', ' b ']]);
      expect(rowsOf('"  x  ",y')).toEqual([['  x  ', 'y']]);
    });

    it('keeps a row that contains only spaces', () => {
      expect(rowsOf('   \n')).toEqual([['   ']]);
    });
  });

  describe('unreadable input', () => {
    it('fails when a quote is never closed', () => {
      expect(parseCsv('a,"b')).toEqual({ ok: false, message: NOT_READABLE_MESSAGE });
    });

    it('fails when a doubled quote leaves the quoted field open', () => {
      expect(parseCsv('"abc""')).toEqual({ ok: false, message: NOT_READABLE_MESSAGE });
    });

    it('fails when a character follows the closing quote', () => {
      expect(parseCsv('"a"b,c')).toEqual({ ok: false, message: NOT_READABLE_MESSAGE });
    });

    it('fails when a space follows the closing quote', () => {
      expect(parseCsv('"a" ,c')).toEqual({ ok: false, message: NOT_READABLE_MESSAGE });
    });

    it('accepts a closing quote followed by a comma or line end', () => {
      expect(rowsOf('"a",b\n"c"\r\n"d"')).toEqual([['a', 'b'], ['c'], ['d']]);
    });
  });
});
