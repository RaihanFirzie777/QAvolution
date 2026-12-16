// Phase 10 task 25.2: tes sumber ModalToast (notifikasi sukses hijau di dalam Modal).
// **Validates: Requirements 23.1, 23.2, 23.4**
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/ModalToast.tsx'), 'utf8');

describe('ModalToast source', () => {
  it('uses safe-area insets from the ModalFrame provider', () => {
    expect(src).toMatch(/useSafeAreaInsets/);
    expect(src).toMatch(/snackbarTopMargin\(insets\.top\)/);
  });

  it('is a polite live region that does not block content', () => {
    expect(src).toMatch(/accessibilityLiveRegion="polite"/);
    expect(src).toMatch(/pointerEvents="box-none"/);
    expect(src).toMatch(/zIndex: 9999/);
  });

  it('has a labelled close button', () => {
    expect(src).toMatch(/accessibilityLabel=\{t\('sc\.snack\.close'\)\}/);
    expect(src).toMatch(/onPress=\{onDismiss\}/);
  });

  it('uses the theme success tone and checkmark icon', () => {
    expect(src).toMatch(/backgroundColor: c\.ok/);
    expect(src).toMatch(/checkmark-circle/);
  });

  it('exports useModalToast with a 4000 ms default and cleans the timer on unmount', () => {
    expect(src).toMatch(/export function useModalToast\(durationMs: number = TOAST_DEFAULT_MS\)/);
    expect(src).toMatch(/useEffect\(\(\) => clearTimer, \[clearTimer\]\)/);
  });

  it('does not import the global SnackbarProvider', () => {
    expect(src).not.toMatch(/SnackbarProvider/);
  });
});
