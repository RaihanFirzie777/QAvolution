import {
  CSV_PICK_MESSAGES,
  classifyFile,
  pickCsvText,
  type CsvPickerPort,
} from '../csvFilePicker';

type Picked = { canceled: true } | { canceled: false; uri: string; name: string | null; mimeType: string | null };

function fakePort(picked: Picked, text = 'a,b\n1,2\n') {
  const reads: string[] = [];
  const port: CsvPickerPort = {
    async pick() {
      return picked;
    },
    async readText(uri) {
      reads.push(uri);
      return text;
    },
  };
  return { port, reads };
}

describe('classifyFile', () => {
  it('accepts a .csv name regardless of the spreadsheet MIME type', () => {
    expect(classifyFile('data.csv', 'application/vnd.ms-excel')).toBe('csv');
  });

  it('recognises XLSX by extension or spreadsheet MIME type', () => {
    expect(classifyFile('data.xlsx', null)).toBe('xlsx');
    expect(
      classifyFile(null, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    ).toBe('xlsx');
  });

  it('accepts CSV MIME types when no name is available', () => {
    expect(classifyFile(null, 'text/csv')).toBe('csv');
    expect(classifyFile(null, 'text/comma-separated-values; charset=utf-8')).toBe('csv');
  });

  it('rejects other files', () => {
    expect(classifyFile('notes.pdf', 'application/pdf')).toBe('not_csv');
    expect(classifyFile(null, null)).toBe('not_csv');
  });
});

describe('pickCsvText', () => {
  it('returns cancelled without reading when the tester cancels', async () => {
    const { port, reads } = fakePort({ canceled: true });
    expect(await pickCsvText(port)).toEqual({ kind: 'cancelled' });
    expect(reads).toEqual([]);
  });

  it('returns the file text for a CSV pick', async () => {
    const { port, reads } = fakePort(
      { canceled: false, uri: 'file:///cache/s.csv', name: 's.csv', mimeType: 'text/csv' },
      'x,y\n',
    );
    expect(await pickCsvText(port)).toEqual({ kind: 'picked', text: 'x,y\n' });
    expect(reads).toEqual(['file:///cache/s.csv']);
  });

  it('rejects XLSX with the Indonesian message and does not read the file', async () => {
    const { port, reads } = fakePort({
      canceled: false,
      uri: 'file:///cache/s.xlsx',
      name: 's.xlsx',
      mimeType: null,
    });
    expect(await pickCsvText(port)).toEqual({
      kind: 'unsupported',
      message: 'Format XLSX belum didukung. Ekspor sheet sebagai CSV.',
    });
    expect(reads).toEqual([]);
  });

  it('rejects non-CSV files with the CSV-not-readable message', async () => {
    const { port, reads } = fakePort({
      canceled: false,
      uri: 'file:///cache/a.pdf',
      name: 'a.pdf',
      mimeType: 'application/pdf',
    });
    expect(await pickCsvText(port)).toEqual({
      kind: 'unsupported',
      message: CSV_PICK_MESSAGES.csvNotReadable,
    });
    expect(reads).toEqual([]);
  });

  it('accepts a .csv file whose MIME type is the Excel one', async () => {
    const { port } = fakePort(
      { canceled: false, uri: 'file:///cache/s.csv', name: 's.csv', mimeType: 'application/vnd.ms-excel' },
      'a\n',
    );
    expect(await pickCsvText(port)).toEqual({ kind: 'picked', text: 'a\n' });
  });

  it('reports an unreadable file when reading fails', async () => {
    const port: CsvPickerPort = {
      async pick() {
        return { canceled: false, uri: 'file:///cache/s.csv', name: 's.csv', mimeType: 'text/csv' };
      },
      async readText() {
        throw new Error('io');
      },
    };
    expect(await pickCsvText(port)).toEqual({
      kind: 'unreadable',
      message: CSV_PICK_MESSAGES.csvNotReadable,
    });
  });

  it('reports a picker failure when the picker throws', async () => {
    const port: CsvPickerPort = {
      async pick() {
        throw new Error('no activity');
      },
      async readText() {
        return '';
      },
    };
    expect(await pickCsvText(port)).toEqual({
      kind: 'unreadable',
      message: CSV_PICK_MESSAGES.pickerFailed,
    });
  });
});
