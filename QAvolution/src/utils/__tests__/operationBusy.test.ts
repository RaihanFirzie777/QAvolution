import * as fc from 'fast-check';
import {
  isOperationBusy,
  resetOperationBusy,
  setOperationBusy,
  subscribeOperationBusy,
} from '../operationBusy';

const names = fc.constantFrom('upload', 'import', 'run');

beforeEach(() => resetOperationBusy());
afterAll(() => resetOperationBusy());

describe('operationBusy examples', () => {
  it('starts idle', () => {
    expect(isOperationBusy()).toBe(false);
  });

  it('two kinds do not overwrite each other', () => {
    setOperationBusy('upload', true);
    setOperationBusy('run', true);
    setOperationBusy('upload', false);
    expect(isOperationBusy()).toBe(true);
    setOperationBusy('run', false);
    expect(isOperationBusy()).toBe(false);
  });

  it('is idempotent and unbalanced false does not go negative', () => {
    setOperationBusy('import', false);
    setOperationBusy('import', false);
    setOperationBusy('import', true);
    setOperationBusy('import', true);
    setOperationBusy('import', false);
    expect(isOperationBusy()).toBe(false);
  });

  it('notifies only when the combined value changes, and unsubscribes', () => {
    const calls: boolean[] = [];
    const off = subscribeOperationBusy((b) => calls.push(b));
    setOperationBusy('upload', true);
    setOperationBusy('run', true);
    setOperationBusy('upload', false);
    setOperationBusy('run', false);
    expect(calls).toEqual([true, false]);
    off();
    setOperationBusy('run', true);
    expect(calls).toEqual([true, false]);
  });
});

describe('operationBusy properties', () => {
  it('busy equals "at least one name active" after any sequence', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(names, fc.boolean()), { maxLength: 40 }), (ops) => {
        resetOperationBusy();
        const model = new Set<string>();
        for (const [n, b] of ops) {
          setOperationBusy(n, b);
          if (b) model.add(n);
          else model.delete(n);
          expect(isOperationBusy()).toBe(model.size > 0);
        }
      }),
      { numRuns: 100 },
    );
  });

  it('false after all active kinds end, even with extra ends', () => {
    fc.assert(
      fc.property(fc.array(names, { maxLength: 20 }), fc.array(names, { maxLength: 20 }), (starts, extra) => {
        resetOperationBusy();
        starts.forEach((n) => setOperationBusy(n, true));
        [...starts, ...extra].forEach((n) => setOperationBusy(n, false));
        expect(isOperationBusy()).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  it('ending one kind leaves other active kinds busy', () => {
    fc.assert(
      fc.property(names, names, (a, b) => {
        fc.pre(a !== b);
        resetOperationBusy();
        setOperationBusy(a, true);
        setOperationBusy(b, true);
        setOperationBusy(a, false);
        expect(isOperationBusy()).toBe(true);
      }),
      { numRuns: 100 },
    );
  });
});
