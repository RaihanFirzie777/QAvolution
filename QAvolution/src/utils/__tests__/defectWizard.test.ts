import fc from 'fast-check';
import { addBlankDefect, canProceedToSend, defectReadiness, isValidPn, newGroup } from '../defectGroup';
import type { ImportedDefect } from '../defectImport';
import {
  canContinueInfo,
  decideSitLookup,
  importToDefects,
  WIZARD_STEPS,
  wizardBack,
  wizardStepState,
  type WizardStep,
} from '../defectWizard';

// Phase 10 Part 3 revisi, task 8.2.
const TODAY = '2026-10-25';

function imp(over: Partial<ImportedDefect> = {}): ImportedDefect {
  return {
    defectId: '',
    detectedDate: '2026-10-20',
    closedDate: null,
    description: 'Tombol tidak responsif',
    assigneePn: '',
    severity: '3-Medium',
    screenshotUrl: null,
    ...over,
  };
}

function dfNumber(id: string): number | null {
  const m = /^DF-(\d+)$/i.exec(id.trim());
  return m ? Number(m[1]) : null;
}

describe('canContinueInfo', () => {
  const base = { title: 'Defect SIT Sprint 3', sitInput: 'BRIMO25-100', source: 'manual' as const, sourceReady: false };

  it('menerima manual dengan judul dan key SIT valid', () => {
    expect(canContinueInfo(base)).toBe(true);
    expect(canContinueInfo({ ...base, sitInput: ' https://jira.bri.co.id/browse/brimo25-100 ' })).toBe(true);
    expect(canContinueInfo({ ...base, sitInput: 'https://jira.bri.co.id/secure/RapidBoard.jspa?selectedIssue=BRIMO25-7' })).toBe(true);
  });

  it('menolak judul kosong atau lebih dari 120 karakter', () => {
    expect(canContinueInfo({ ...base, title: '   ' })).toBe(false);
    expect(canContinueInfo({ ...base, title: 'a'.repeat(121) })).toBe(false);
    expect(canContinueInfo({ ...base, title: 'a'.repeat(120) })).toBe(true);
  });

  it('menolak link SIT yang tidak terurai', () => {
    expect(canContinueInfo({ ...base, sitInput: '' })).toBe(false);
    expect(canContinueInfo({ ...base, sitInput: 'bukan key' })).toBe(false);
  });

  it('CSV dan link butuh sourceReady', () => {
    expect(canContinueInfo({ ...base, source: 'csv' })).toBe(false);
    expect(canContinueInfo({ ...base, source: 'link' })).toBe(false);
    expect(canContinueInfo({ ...base, source: 'csv', sourceReady: true })).toBe(true);
    expect(canContinueInfo({ ...base, source: 'link', sourceReady: true })).toBe(true);
  });
});

describe('wizardBack', () => {
  it('contoh', () => {
    expect(wizardBack('send', false)).toBe('review');
    expect(wizardBack('review', false)).toBe('close');
    expect(wizardBack('info', false)).toBe('close');
    expect(wizardBack('send', true)).toBe('stay');
  });

  // Property 7: Back tidak bergerak saat sibuk.
  // **Validates: Requirements 11.2, 11.3**
  it('Property 7: sibuk selalu stay; tidak sibuk send->review, lainnya close', () => {
    fc.assert(
      fc.property(fc.constantFrom<WizardStep>('info', 'review', 'send'), fc.boolean(), (step, busy) => {
        const r = wizardBack(step, busy);
        if (busy) return r === 'stay';
        return r === (step === 'send' ? 'review' : 'close');
      }),
      { numRuns: 100 },
    );
  });
});

describe('decideSitLookup', () => {
  it('memetakan galat', () => {
    expect(decideSitLookup({ ok: false, error: { kind: 'network' } }, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.network' });
    expect(decideSitLookup({ ok: false, error: { kind: 'http', status: 401 } }, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.pat' });
    expect(decideSitLookup({ ok: false, error: { kind: 'http', status: 403 } }, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.pat' });
    expect(decideSitLookup({ ok: false, error: { kind: 'http', status: 404 } }, 'A-1')).toEqual({ ok: false, errorKey: 'defect.sit.notFound' });
    expect(decideSitLookup({ ok: false, error: { kind: 'http', status: 500 } }, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.generic' });
  });

  it('menolak sub-task dan tipe defect', () => {
    const sub = { ok: true as const, value: { key: 'A-1', summary: 'x', issueTypeName: 'Sub-task' } };
    expect(decideSitLookup(sub, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.parent' });
    const def = { ok: true as const, value: { key: 'A-1', summary: 'x', issueTypeName: 'Defect Task' } };
    expect(decideSitLookup(def, 'A-1')).toEqual({ ok: false, errorKey: 'defect.error.parent' });
  });

  it('menerima Task dan memakai requestedKey bila key kosong', () => {
    expect(decideSitLookup({ ok: true, value: { key: 'BRIMO25-100', summary: 'SIT', issueTypeName: 'Task' } }, 'X-1')).toEqual({
      ok: true,
      key: 'BRIMO25-100',
      title: 'SIT',
    });
    expect(decideSitLookup({ ok: true, value: { key: '', summary: 'SIT' } }, 'BRIMO25-9')).toEqual({
      ok: true,
      key: 'BRIMO25-9',
      title: 'SIT',
    });
  });
});

describe('importToDefects', () => {
  it('mempertahankan ID berkas, membuang ganda, mengisi ID kosong setelah yang terbesar', () => {
    const r = importToDefects(
      [
        imp({ defectId: 'DF-03' }),
        imp({ defectId: '' }),
        imp({ defectId: 'df-03', description: 'ganda' }),
        imp({ defectId: 'DF-01' }),
        imp({ defectId: '  ' }),
      ],
      TODAY,
    );
    expect(r.defects.map((d) => d.defectId)).toEqual(['DF-03', 'DF-04', 'DF-01', 'DF-05']);
    expect(r.duplicates).toBe(1);
    expect(r.duplicateIds).toEqual(['df-03']);
  });

  it('memetakan PN, catatan, screenshot, dan field lama', () => {
    const r = importToDefects(
      [
        imp({ defectId: 'DF-01', assigneePn: ' 90187245 ', screenshotUrl: 'https://img/1.png' }),
        imp({ defectId: 'DF-02', assigneePn: ' Rauf ' }),
        imp({ defectId: 'DF-03', assigneePn: '' }),
      ],
      TODAY,
      '2026-10-25T08:00:00.000Z',
    );
    const [a, b, c] = r.defects;
    expect(a.assigneePn).toBe('90187245');
    expect(a.assigneeNote).toBeUndefined();
    expect(a.screenshotUrl).toBe('https://img/1.png');
    expect(a.screenshotUri).toBeNull();
    expect(a.jiraKey).toBeNull();
    expect(a.jiraStatus).toBeNull();
    expect(a).not.toHaveProperty('projectId');
    expect(a).not.toHaveProperty('sitTaskKey');
    expect(a.createdAt).toBe('2026-10-25T08:00:00.000Z');
    expect(b.assigneePn).toBe('');
    expect(b.assigneeNote).toBe('Rauf');
    expect(b.screenshotUrl).toBeUndefined();
    expect(c.assigneePn).toBe('');
    expect(c.assigneeNote).toBeUndefined();
  });

  it('daftar kosong', () => {
    expect(importToDefects([], TODAY)).toEqual({ defects: [], duplicates: 0, duplicateIds: [] });
  });

  // Property 2: Defect ID unik di dalam kelompok.
  // **Validates: Requirements 4.6, 5.4**
  it('Property 2: ID unik, ID berkas tidak ganda dipertahankan, ID otomatis lebih besar dari terbesar sebelumnya', () => {
    const idArb = fc.oneof(
      fc.constant(''),
      fc.constant('  '),
      fc.integer({ min: 1, max: 120 }).map((n) => `DF-${String(n).padStart(2, '0')}`),
      fc.integer({ min: 1, max: 120 }).map((n) => `df-${n}`),
      fc.constantFrom('BUG-1', 'X', 'Login-01'),
    );
    fc.assert(
      fc.property(
        fc.array(idArb, { maxLength: 25 }),
        fc.integer({ min: 0, max: 5 }),
        (rawIds, extra) => {
          const r = importToDefects(rawIds.map((defectId) => imp({ defectId })), TODAY);

          // ID berkas tidak ganda (kemunculan pertama) dipertahankan, berurutan.
          const firsts: string[] = [];
          const seen = new Set<string>();
          let dup = 0;
          for (const raw of rawIds) {
            const t = raw.trim();
            if (t === '') continue;
            if (seen.has(t.toUpperCase())) {
              dup += 1;
              continue;
            }
            seen.add(t.toUpperCase());
            firsts.push(t);
          }
          const fileIdsOut = r.defects.map((d) => d.defectId).filter((id) => seen.has(id.toUpperCase()) && firsts.includes(id));
          expect(fileIdsOut).toEqual(firsts);
          expect(r.duplicates).toBe(dup);
          expect(r.defects.length).toBe(rawIds.length - dup);

          // ID otomatis berbentuk DF-NN dan lebih besar dari DF terbesar di berkas.
          const maxFile = Math.max(0, ...firsts.map((id) => dfNumber(id) ?? 0));
          const autos = r.defects.map((d) => d.defectId).filter((id) => !firsts.includes(id));
          for (const id of autos) {
            expect(id).toMatch(/^DF-\d{2,}$/);
            expect(dfNumber(id) as number).toBeGreaterThan(maxFile);
          }

          // Lalu rangkaian addBlankDefect.
          let group = newGroup({
            id: 'g1',
            title: 'T',
            sitTaskKey: 'BRIMO25-1',
            sitTaskTitle: 'SIT',
            source: 'csv',
            defects: r.defects,
            now: '2026-10-25T00:00:00.000Z',
          });
          for (let i = 0; i < extra; i += 1) {
            const before = Math.max(0, ...group.defects.map((d) => dfNumber(d.defectId) ?? 0));
            group = addBlankDefect(group, TODAY);
            const added = group.defects[group.defects.length - 1].defectId;
            expect(added).toMatch(/^DF-\d{2,}$/);
            expect(dfNumber(added) as number).toBeGreaterThan(before);
          }

          const upper = group.defects.map((d) => d.defectId.toUpperCase());
          expect(new Set(upper).size).toBe(upper.length);
        },
      ),
      { numRuns: 200 },
    );
  });

  // Property 3: PN awal hanya dari nilai PN.
  // **Validates: Requirements 4.7**
  it('Property 3: assigneePn terisi tepat ketika isValidPn, selain itu kosong dengan catatan trim', () => {
    const ws = fc.constantFrom('', ' ', '  ', '\t');
    const valueArb = fc.oneof(
      fc.tuple(ws, fc.stringMatching(/^\d{5,12}$/), ws).map(([a, b, c]) => a + b + c),
      fc.stringMatching(/^\d{1,4}$/),
      fc.stringMatching(/^\d{13,15}$/),
      fc.constantFrom('Rauf', ' Rauf ', '', '   ', '9018 7245', 'PN90187245'),
      fc.string({ maxLength: 15 }),
    );
    fc.assert(
      fc.property(fc.array(valueArb, { minLength: 1, maxLength: 10 }), (values) => {
        const r = importToDefects(values.map((assigneePn) => imp({ assigneePn })), TODAY);
        expect(r.defects.length).toBe(values.length);
        values.forEach((v, i) => {
          const d = r.defects[i];
          const t = v.trim();
          if (isValidPn(v)) {
            expect(d.assigneePn).toBe(t);
            expect(d.assigneeNote).toBeUndefined();
          } else {
            expect(d.assigneePn).toBe('');
            expect(d.assigneeNote).toBe(t === '' ? undefined : t);
          }
        });
      }),
      { numRuns: 200 },
    );
  });
});

// Task 11.4: header langkah wizard.
describe('wizardStepState', () => {
  it('menandai langkah sebelum aktif sebagai done dan sesudahnya todo', () => {
    expect(WIZARD_STEPS).toEqual(['info', 'review', 'send']);
    expect(WIZARD_STEPS.map((s) => wizardStepState(s, 'info'))).toEqual(['active', 'todo', 'todo']);
    expect(WIZARD_STEPS.map((s) => wizardStepState(s, 'review'))).toEqual(['done', 'active', 'todo']);
    expect(WIZARD_STEPS.map((s) => wizardStepState(s, 'send'))).toEqual(['done', 'done', 'active']);
  });
});

// Revisi Req 4.3: baris bertanggal tidak valid masuk Review dan wajib diperbaiki sebelum kirim.
describe('importToDefects dengan Detected Date tidak valid', () => {
  it('Detected Date kosong ditandai alasan date dan menahan Lanjut ke kirim', () => {
    const r = importToDefects([imp({ detectedDate: '', invalidDate: true, assigneePn: '90187245' })], TODAY);
    expect(r.defects[0].detectedDate).toBe('');
    const readiness = defectReadiness(r.defects[0], TODAY);
    expect(readiness.status).toBe('incomplete');
    expect(readiness.reasons).toEqual(['date']);
    const g = newGroup({ id: 'g', title: 'T', sitTaskKey: 'BRIMO25-1', sitTaskTitle: '', source: 'csv', defects: r.defects, now: `${TODAY}T00:00:00.000Z` });
    expect(canProceedToSend(g, TODAY)).toBe(false);
    const fixed = { ...g, defects: [{ ...g.defects[0], detectedDate: '2026-10-20' }] };
    expect(canProceedToSend(fixed, TODAY)).toBe(true);
  });
});
