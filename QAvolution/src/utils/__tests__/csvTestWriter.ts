// src/utils/__tests__/csvTestWriter.ts
// Test-only helper (not a test file). The production module utils/csvWriter.ts is
// deleted in phase13-cleanup because only tests used it; this copy keeps the same
// rules so the parseCsv round-trip tests keep running.
//
// writeCsv is the inverse of parseCsv for valid tables: a field is wrapped in
// double quotes only when it contains a comma, a double quote, CR, or LF, and
// any double quote inside a quoted field is doubled. Rows are separated by LF.
// No BOM is written.

const NEEDS_QUOTES = /[",\r\n]/;

function escapeField(field: string): string {
  if (!NEEDS_QUOTES.test(field)) return field;
  return `"${field.replace(/"/g, '""')}"`;
}

export function writeCsv(rows: string[][]): string {
  return rows.map((row) => row.map(escapeField).join(',')).join('\n');
}
