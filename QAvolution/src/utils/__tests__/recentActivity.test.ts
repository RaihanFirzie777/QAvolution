import fc from 'fast-check';
import * as fs from 'fs';
import * as path from 'path';
import type { EvidenceItem, RunTestCaseResult, ScenarioTestCase } from '../../types/scenario';
import {
  activityTimeOf,
  recentActivity,
  relativeTimeParts,
  sanitizeResultActivity,
  stampEntry,
} from '../recentActivity';

// Phase 13 Part 2 task 79.2: Recent Activity (Requirement 85).

const tc = (i: number): ScenarioTestCase => ({
  id: `T${i}`,
  projectId: 'P',
  functionName: 'F',
  name: `Judul ${i}`,
  testData: '',
  steps: ['a'],
  expectedResult: 'b',
  order: i,
});

const ev = (id: string, capturedAt: string): EvidenceItem => ({
  id,
  testCaseId: 'T',
  type: 'image',
  uri: 'file://x',
  device: 'Android',
  capturedAt,
});

const BASE = Date.parse('2026-12-01T00:00:00.000Z');
const isoArb = fc.integer({ min: 0, max: 10_000 }).map((m) => new Date(BASE + m * 60_000).toISOString());

const entryArb = (id: string) =>
  fc.record({
    scenarioTestCaseId: fc.constant(id),
    result: fc.constantFrom(null, 'Pass', 'Fail', 'Blocked'),
    evidence: fc.array(isoArb.map((at) => ev(`E${at}`, at)), { maxLength: 3 }),
    updatedAt: fc.option(fc.oneof(isoArb, fc.constant('rusak')), { nil: undefined }),
  }) as fc.Arbitrary<RunTestCaseResult>;

describe('recentActivity', () => {
  // Feature: phase13-finalized-project-2, Property 1: Urutan Aktivitas_Terbaru
  // **Validates: Requirements 85.4, 85.5**
  it('Property 1: panjang <= limit, semua ber-waktu, waktu menurun, seri urut nomor menaik', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 12 }).chain((n) =>
          fc.tuple(
            fc.constant(Array.from({ length: n }, (_, i) => tc(i + 1))),
            fc.tuple(...Array.from({ length: n }, (_, i) => fc.option(entryArb(`T${i + 1}`), { nil: undefined }))),
            fc.integer({ min: 0, max: 6 }),
          ),
        ),
        ([tcs, maybe, limit]) => {
          const results = (maybe as (RunTestCaseResult | undefined)[]).filter((r): r is RunTestCaseResult => !!r);
          const out = recentActivity(tcs, results, limit);
          const timed = results.filter((r) => activityTimeOf(r) !== null).length;
          expect(out.length).toBeLessThanOrEqual(limit);
          expect(out.length).toBe(Math.min(limit, timed));
          for (let i = 1; i < out.length; i += 1) {
            const a = Date.parse(out[i - 1].at);
            const b = Date.parse(out[i].at);
            expect(a).toBeGreaterThanOrEqual(b);
            if (a === b) expect(out[i - 1].no).toBeLessThan(out[i].no);
          }
          for (const item of out) expect(Number.isNaN(Date.parse(item.at))).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('contoh: updatedAt didahulukan, data lama memakai capturedAt evidence terbaru, tanpa waktu dilewati', () => {
    const results: RunTestCaseResult[] = [
      { scenarioTestCaseId: 'T1', result: 'Pass', evidence: [], updatedAt: '2026-12-02T10:00:00.000Z', updatedBy: { pn: '1', name: 'Ani' } },
      { scenarioTestCaseId: 'T2', result: 'Fail', evidence: [ev('a', '2026-12-02T09:00:00.000Z'), ev('b', '2026-12-02T11:00:00.000Z')] },
      { scenarioTestCaseId: 'T3', result: 'Blocked', evidence: [] },
    ];
    const out = recentActivity([tc(1), tc(2), tc(3)], results);
    expect(out.map((o) => o.tcId)).toEqual(['T2', 'T1']);
    expect(out[0]).toMatchObject({ no: 2, result: 'Fail', at: '2026-12-02T11:00:00.000Z', by: null });
    expect(out[1].by).toEqual({ pn: '1', name: 'Ani' });
    expect(recentActivity([tc(1)], results, 0)).toEqual([]);
  });
});

describe('relativeTimeParts', () => {
  const now = new Date('2026-12-30T12:00:00.000Z');
  it.each([
    ['2026-12-30T11:59:30.000Z', { kind: 'now' }],
    ['2026-12-30T12:05:00.000Z', { kind: 'now' }],
    ['2026-12-30T11:58:00.000Z', { kind: 'min', n: 2 }],
    ['2026-12-30T09:00:00.000Z', { kind: 'hour', n: 3 }],
    ['2026-12-28T12:00:00.000Z', { kind: 'day', n: 2 }],
    ['2026-12-20T12:00:00.000Z', { kind: 'date' }],
  ])('%s', (iso, expected) => {
    expect(relativeTimeParts(iso, now)).toEqual(expected);
  });
  it('ISO tidak valid: null', () => {
    expect(relativeTimeParts('bukan', now)).toBeNull();
    expect(relativeTimeParts('', now)).toBeNull();
  });
});

describe('stampEntry dan sanitizeResultActivity', () => {
  it('stempel mengisi updatedAt dan updatedBy tanpa mengubah masukan', () => {
    const e: RunTestCaseResult = { scenarioTestCaseId: 'T1', result: 'Pass', evidence: [] };
    const out = stampEntry(e, { pn: '9', name: '  ' }, new Date('2026-12-30T00:00:00.000Z'));
    expect(out).toEqual({ ...e, updatedAt: '2026-12-30T00:00:00.000Z', updatedBy: { pn: '9', name: null } });
    expect(e).toEqual({ scenarioTestCaseId: 'T1', result: 'Pass', evidence: [] });
  });

  it('field rusak dibuang, field valid dan objek tanpa field tetap', () => {
    const ok: RunTestCaseResult = { scenarioTestCaseId: 'T', result: null, evidence: [] };
    expect(sanitizeResultActivity(ok)).toBe(ok);
    const good = { ...ok, updatedAt: '2026-12-30T00:00:00.000Z', updatedBy: { pn: '1', name: null } };
    expect(sanitizeResultActivity(good)).toBe(good);
    const bad = { ...ok, updatedAt: 'x', updatedBy: { pn: 1 } } as unknown as RunTestCaseResult;
    expect(sanitizeResultActivity(bad)).toEqual(ok);
  });
});

describe('kemurnian', () => {
  it('Tes_Sumber: recentActivity.ts murni', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'recentActivity.ts'), 'utf8');
    expect(src).not.toMatch(/from 'react'/);
    expect(src).not.toContain('react-native');
    expect(src).not.toContain('fetch(');
  });
});
