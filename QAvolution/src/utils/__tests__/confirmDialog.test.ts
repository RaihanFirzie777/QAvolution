// Phase 10 task 56.1: model murni dialog konfirmasi generik.
// **Validates: Requirements 54.1, 54.2, 54.4**
import * as fc from 'fast-check';
import { confirmSpec, createConfirmController, type ConfirmSpec } from '../confirmDialog';

function setup() {
  const events: Array<ConfirmSpec | null> = [];
  const calls: string[] = [];
  const ctl = createConfirmController((s) => events.push(s));
  const spec = (over: Partial<ConfirmSpec> = {}): ConfirmSpec => ({
    title: 'T',
    message: 'M',
    confirmLabel: 'Ya',
    cancelLabel: 'Batal',
    onConfirm: () => calls.push('confirm'),
    onCancel: () => calls.push('cancel'),
    ...over,
  });
  return { ctl, events, calls, spec };
}

describe('confirmSpec', () => {
  it('menyusun teks dengan nada default', () => {
    expect(confirmSpec('J', 'P', { confirmLabel: 'OK', cancelLabel: 'Batal' })).toEqual({
      title: 'J',
      message: 'P',
      confirmLabel: 'OK',
      cancelLabel: 'Batal',
      tone: 'default',
    });
  });

  it('mempertahankan nada danger', () => {
    expect(confirmSpec('J', 'P', { confirmLabel: 'Hapus', cancelLabel: 'Batal', tone: 'danger' }).tone).toBe('danger');
  });
});

describe('createConfirmController', () => {
  it('open menyimpan spec dan memberi tahu pendengar', () => {
    const { ctl, events, spec } = setup();
    const s = spec();
    ctl.open(s);
    expect(events).toEqual([s]);
    expect(ctl.isOpen()).toBe(true);
  });

  it('confirm menutup dulu lalu memanggil onConfirm sekali', () => {
    const { ctl, events, calls, spec } = setup();
    let openAtCallback: boolean | null = null;
    ctl.open(spec({ onConfirm: () => { openAtCallback = ctl.isOpen(); calls.push('confirm'); } }));
    ctl.confirm();
    ctl.confirm();
    expect(openAtCallback).toBe(false);
    expect(calls).toEqual(['confirm']);
    expect(events[events.length - 1]).toBeNull();
  });

  it('cancel menutup lalu memanggil onCancel; onCancel opsional', () => {
    const { ctl, calls, spec } = setup();
    ctl.open(spec());
    ctl.cancel();
    ctl.cancel();
    expect(calls).toEqual(['cancel']);
    ctl.open(spec({ onCancel: undefined }));
    expect(() => ctl.cancel()).not.toThrow();
    expect(ctl.isOpen()).toBe(false);
  });

  it('confirm atau cancel tanpa dialog terbuka tidak melakukan apa-apa', () => {
    const { ctl, events, calls } = setup();
    ctl.confirm();
    ctl.cancel();
    expect(calls).toEqual([]);
    expect(events).toEqual([]);
  });

  it('memakai callback dari spec terbaru', () => {
    const { ctl, calls, spec } = setup();
    ctl.open(spec({ onConfirm: () => calls.push('lama') }));
    ctl.open(spec({ onConfirm: () => calls.push('baru') }));
    ctl.confirm();
    expect(calls).toEqual(['baru']);
  });

  it('setelah dispose tidak ada notifikasi state; attach memulihkan (StrictMode)', () => {
    const { ctl, events, calls, spec } = setup();
    ctl.open(spec());
    const before = events.length;
    ctl.dispose();
    ctl.confirm();
    ctl.open(spec());
    expect(events.length).toBe(before);
    expect(calls).toEqual([]);
    ctl.attach();
    ctl.open(spec());
    expect(events.length).toBe(before + 1);
    expect(ctl.isOpen()).toBe(true);
  });

  it('properti: callback terpanggil tepat sekali per pembukaan, apa pun urutan ketukan', () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom('confirm', 'cancel'), { minLength: 1, maxLength: 8 }), (taps) => {
        const { ctl, calls, spec } = setup();
        ctl.open(spec());
        for (const t of taps) (t === 'confirm' ? ctl.confirm : ctl.cancel)();
        expect(calls).toEqual([taps[0]]);
        expect(ctl.isOpen()).toBe(false);
      }),
    );
  });
});
