import { SNACKBAR_SLIDE_OFFSET, SNACKBAR_TOP_GAP, snackbarTopMargin } from '../snackbarLayout';

describe('snackbarTopMargin', () => {
  it('menambahkan jarak kecil pada inset atas', () => {
    expect(snackbarTopMargin(44)).toBe(44 + SNACKBAR_TOP_GAP);
  });

  it('memakai 0 untuk inset tidak valid atau negatif', () => {
    expect(snackbarTopMargin(-5)).toBe(SNACKBAR_TOP_GAP);
    expect(snackbarTopMargin(Number.NaN)).toBe(SNACKBAR_TOP_GAP);
  });

  it('offset animasi negatif (masuk dari atas)', () => {
    expect(SNACKBAR_SLIDE_OFFSET).toBeLessThan(0);
  });
});
