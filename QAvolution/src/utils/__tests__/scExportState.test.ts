import fc from 'fast-check';
import {
  FALLBACK_KINDS,
  INITIAL_EXPORT_TABS,
  anyBusy,
  exportButtonEnabled,
  isBusy,
  reasonMessageKey,
  reduceExport,
  resetTabOnSourceChange,
  type ExportEvent,
  type ExportState,
  type ExportTab,
  type ExportTabs,
  type FallbackKind,
  type FallbackReason,
} from '../scExportState';
import { DICT } from '../../i18n/locales';

const NUM_RUNS = 100;

type Phase = ExportState['phase'];
const PHASES: readonly Phase[] = ['idle', 'resolving', 'confluence', 'building', 'done', 'error'];
const BUSY: readonly Phase[] = ['resolving', 'confluence', 'building'];

// ---------- Generator ----------

const kindArb = fc.constantFrom<FallbackKind>(...FALLBACK_KINDS);
// Status: tidak ada, kode HTTP, atau angka tidak finite (tidak boleh ikut ke reason hasil).
const statusArb = fc.oneof(
  fc.constant(undefined),
  fc.integer({ min: 100, max: 599 }),
  fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
);
const reasonArb: fc.Arbitrary<FallbackReason> = fc
  .tuple(kindArb, statusArb)
  .map(([kind, status]) => (status === undefined ? { kind } : { kind, status }));
const nameArb = fc.string({ maxLength: 12 });

const eventArb: fc.Arbitrary<ExportEvent> = fc.oneof(
  fc.record({
    type: fc.constant<'start'>('start'),
    mode: fc.constantFrom<'project' | 'link'>('project', 'link'),
    hasScPage: fc.boolean(),
  }),
  fc.constant<ExportEvent>({ type: 'resolved' }),
  fc.record({ type: fc.constant<'fallback'>('fallback'), reason: reasonArb }),
  fc.record({ type: fc.constant<'confluenceOk'>('confluenceOk'), fileUri: nameArb, fileName: nameArb }),
  fc.record({ type: fc.constant<'built'>('built'), fileUri: nameArb, fileName: nameArb }),
  fc.record({ type: fc.constant<'failed'>('failed'), messageKey: nameArb, retryable: fc.boolean() }),
  fc.constant<ExportEvent>({ type: 'reset' }),
);

// ---------- Model rujukan (diagram "Mesin keadaan Layar_Export") ----------

/** Reason setelah salinan: `status` hanya bila angka finite. */
function expectedReason(r: FallbackReason): FallbackReason {
  return typeof r.status === 'number' && Number.isFinite(r.status) ? { kind: r.kind, status: r.status } : { kind: r.kind };
}

/** State berikut yang diharapkan, atau null bila event tidak sah untuk fase saat ini. */
function modelNext(s: ExportState, e: ExportEvent): ExportState | null {
  switch (e.type) {
    case 'start':
      if (BUSY.includes(s.phase)) return null;
      if (e.mode === 'link') return { phase: 'resolving' };
      return e.hasScPage ? { phase: 'confluence' } : { phase: 'building', reason: { kind: 'no_sc_page' } };
    case 'resolved':
      return s.phase === 'resolving' ? { phase: 'confluence' } : null;
    case 'fallback':
      return s.phase === 'confluence' ? { phase: 'building', reason: expectedReason(e.reason) } : null;
    case 'confluenceOk':
      return s.phase === 'confluence'
        ? { phase: 'done', source: 'confluence', fileUri: e.fileUri, fileName: e.fileName }
        : null;
    case 'built':
      return s.phase === 'building'
        ? { phase: 'done', source: 'local', fileUri: e.fileUri, fileName: e.fileName, reason: s.reason }
        : null;
    case 'failed':
      return BUSY.includes(s.phase) ? { phase: 'error', messageKey: e.messageKey, retryable: e.retryable } : null;
    case 'reset':
      return s.phase === 'done' || s.phase === 'error' ? { phase: 'idle' } : null;
  }
}

// ---------- Property 18 ----------

describe('Feature: phase12-sc-preview-pdf, Property 18: Invarian mesin keadaan export', () => {
  // **Validates: Requirements 38.1, 38.2**
  it('urutan event acak dari idle menjaga fase sah, isBusy, reason done, dan event tidak sah tanpa efek', () => {
    fc.assert(
      fc.property(fc.array(eventArb, { maxLength: 40 }), (events) => {
        let state: ExportState = { phase: 'idle' };
        // true bila building/done saat ini berasal dari start project tanpa SC Page.
        let fromNoScPage = false;
        for (const event of events) {
          const expected = modelNext(state, event);
          const next = reduceExport(state, event);

          if (expected === null) {
            // Event tidak sah (termasuk start dari fase sibuk): objek state yang sama.
            expect(next).toBe(state);
          } else {
            expect(next).toEqual(expected);
            if (event.type === 'start') fromNoScPage = event.mode === 'project' && !event.hasScPage;
            else if (event.type === 'fallback') fromNoScPage = false;
          }

          expect(PHASES).toContain(next.phase);
          expect(isBusy(next)).toBe(BUSY.includes(next.phase));
          if (next.phase === 'done') {
            if (next.source === 'confluence') {
              expect('reason' in next).toBe(false);
            } else {
              expect(next.source).toBe('local');
              expect(next.reason).toBeDefined();
              if (fromNoScPage) expect(next.reason).toEqual({ kind: 'no_sc_page' });
            }
          }
          if (next.phase === 'building') expect(next.reason).toBeDefined();
          if (next.phase === 'building' && fromNoScPage) expect(next.reason).toEqual({ kind: 'no_sc_page' });

          state = next;
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------- Contoh ----------

describe('reasonMessageKey', () => {
  it('FALLBACK_KINDS memuat tujuh kind unik', () => {
    expect(new Set(FALLBACK_KINDS).size).toBe(7);
    expect(FALLBACK_KINDS).toHaveLength(7);
  });

  it.each(FALLBACK_KINDS.map((k) => [k]))('kind %s memetakan ke scx.reason.<kind> yang ada di id dan en', (kind) => {
    const key = reasonMessageKey({ kind });
    expect(key).toBe(`scx.reason.${kind}`);
    expect(typeof DICT.id[key]).toBe('string');
    expect(DICT.id[key].trim()).not.toBe('');
    expect(typeof DICT.en[key]).toBe('string');
    expect(DICT.en[key].trim()).not.toBe('');
  });

  it('status tidak memengaruhi kunci', () => {
    expect(reasonMessageKey({ kind: 'http', status: 403 })).toBe('scx.reason.http');
  });
});

describe('contoh transisi', () => {
  it('start dari fase sibuk ditolak dan failed dari confluence menjadi error', () => {
    const confluence = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: true });
    expect(confluence).toEqual({ phase: 'confluence' });
    expect(reduceExport(confluence, { type: 'start', mode: 'link', hasScPage: false })).toBe(confluence);
    expect(reduceExport(confluence, { type: 'failed', messageKey: 'x', retryable: true })).toEqual({
      phase: 'error',
      messageKey: 'x',
      retryable: true,
    });
  });

  it('project tanpa SC Page berakhir done local dengan reason no_sc_page', () => {
    const building = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: false });
    const done = reduceExport(building, { type: 'built', fileUri: 'file:///a.pdf', fileName: 'a.pdf' });
    expect(done).toEqual({
      phase: 'done',
      source: 'local',
      fileUri: 'file:///a.pdf',
      fileName: 'a.pdf',
      reason: { kind: 'no_sc_page' },
    });
  });
});

// ---------- State_Tab per tab (Phase 12 Enhancement task 48.2) ----------

const TABS: readonly ExportTab[] = ['project', 'link'];
const tabArb = fc.constantFrom<ExportTab>(...TABS);

/** ExportState acak: setiap fase dengan isi acak. */
const stateArb: fc.Arbitrary<ExportState> = fc.oneof(
  fc.constant<ExportState>({ phase: 'idle' }),
  fc.constant<ExportState>({ phase: 'resolving' }),
  fc.constant<ExportState>({ phase: 'confluence' }),
  reasonArb.map((reason): ExportState => ({ phase: 'building', reason })),
  fc
    .record({
      source: fc.constantFrom<'confluence' | 'local'>('confluence', 'local'),
      fileUri: nameArb,
      fileName: nameArb,
      reason: fc.option(reasonArb, { nil: undefined }),
    })
    .map(({ source, fileUri, fileName, reason }): ExportState =>
      reason === undefined
        ? { phase: 'done', source, fileUri, fileName }
        : { phase: 'done', source, fileUri, fileName, reason },
    ),
  fc
    .record({ messageKey: nameArb, retryable: fc.boolean() })
    .map(({ messageKey, retryable }): ExportState => ({ phase: 'error', messageKey, retryable })),
);

const tabsArb: fc.Arbitrary<ExportTabs> = fc.record({ project: stateArb, link: stateArb });

describe('Feature: phase12-enhancement, Property 1: Tombol Export mengikuti model', () => {
  // **Validates: Requirements 41.1, 41.2, 41.3**
  it('exportButtonEnabled sama dengan !anyBusy && tab aktif bukan done && sourceReady; anyBusy = isBusy salah satu tab', () => {
    fc.assert(
      fc.property(tabsArb, tabArb, fc.boolean(), (tabs, mode, sourceReady) => {
        const busyModel = BUSY.includes(tabs.project.phase) || BUSY.includes(tabs.link.phase);
        expect(anyBusy(tabs)).toBe(isBusy(tabs.project) || isBusy(tabs.link));
        expect(anyBusy(tabs)).toBe(busyModel);
        expect(exportButtonEnabled({ tabs, mode, sourceReady })).toBe(
          !busyModel && tabs[mode].phase !== 'done' && sourceReady,
        );
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('Feature: phase12-enhancement, Property 2: Reset sumber hanya menyentuh tab itu', () => {
  // **Validates: Requirements 41.4, 41.5**
  it('done atau error di tab x menjadi idle, fase lain tetap; tab lain selalu referensi yang sama', () => {
    fc.assert(
      fc.property(tabsArb, tabArb, (tabs, x) => {
        const other: ExportTab = x === 'project' ? 'link' : 'project';
        const before = tabs[x];
        const snapshot = { project: tabs.project, link: tabs.link, phase: before.phase };
        const next = resetTabOnSourceChange(tabs, x);

        if (before.phase === 'done' || before.phase === 'error') {
          expect(next[x]).toEqual({ phase: 'idle' });
        } else {
          expect(next[x]).toBe(before);
        }
        expect(next[other]).toBe(tabs[other]);
        expect(Object.keys(next).sort()).toEqual(['link', 'project']);
        // Masukan tidak diubah.
        expect(tabs.project).toBe(snapshot.project);
        expect(tabs.link).toBe(snapshot.link);
        expect(tabs[x].phase).toBe(snapshot.phase);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

describe('INITIAL_EXPORT_TABS', () => {
  it('kedua tab idle, tidak sibuk, dan Export aktif hanya bila sumber terisi', () => {
    expect(INITIAL_EXPORT_TABS).toEqual({ project: { phase: 'idle' }, link: { phase: 'idle' } });
    expect(Object.keys(INITIAL_EXPORT_TABS).sort()).toEqual(['link', 'project']);
    expect(anyBusy(INITIAL_EXPORT_TABS)).toBe(false);
    for (const mode of TABS) {
      expect(exportButtonEnabled({ tabs: INITIAL_EXPORT_TABS, mode, sourceReady: true })).toBe(true);
      expect(exportButtonEnabled({ tabs: INITIAL_EXPORT_TABS, mode, sourceReady: false })).toBe(false);
    }
  });

  it('reset pada tab idle mengembalikan objek yang sama', () => {
    for (const tab of TABS) expect(resetTabOnSourceChange(INITIAL_EXPORT_TABS, tab)).toBe(INITIAL_EXPORT_TABS);
  });

  it('beku sehingga tidak bisa diubah tanpa sengaja', () => {
    expect(Object.isFrozen(INITIAL_EXPORT_TABS)).toBe(true);
    expect(Object.isFrozen(INITIAL_EXPORT_TABS.project)).toBe(true);
    expect(Object.isFrozen(INITIAL_EXPORT_TABS.link)).toBe(true);
  });
});
