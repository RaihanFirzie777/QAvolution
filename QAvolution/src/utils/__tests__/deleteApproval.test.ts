// Phase 11 Part 2 task 23.1 (Requirement 15.2, 15.4, 15.8): logika murni persetujuan hapus project.
import * as fc from 'fast-check';
import {
  approvalProgress,
  canExecute,
  createDeleteRequest,
  decide,
  DELETE_REQUEST_TTL_MS,
  normalizeDeleteRequest,
  pendingFor,
  requestStatus,
} from '../deleteApproval';
import type { DeleteRequest } from '../deleteApproval';

const T0 = new Date('2025-03-01T00:00:00.000Z');
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);
const HOUR = 3600 * 1000;

const A = { pn: '10000001', name: 'Ani' };
const B = { pn: '10000002', name: 'Budi' };
const C = { pn: '10000003', name: 'Cici' };

const make = (members = [A, B, C], requester = A) => createDeleteRequest(members, requester, 'Proyek X', T0, 'req-1');

describe('createDeleteRequest', () => {
  it('pengaju otomatis approved, anggota lain pending, kedaluwarsa 7 hari', () => {
    const r = make();
    expect(r).toMatchObject({
      id: 'req-1',
      projectTitle: 'Proyek X',
      requesterPn: A.pn,
      requesterName: 'Ani',
      createdAt: T0.toISOString(),
      expiresAt: new Date(T0.getTime() + DELETE_REQUEST_TTL_MS).toISOString(),
    });
    expect(DELETE_REQUEST_TTL_MS).toBe(7 * 24 * HOUR);
    expect(r.approvals[A.pn]).toEqual({ name: 'Ani', decision: 'approved', decidedAt: T0.toISOString() });
    expect(r.approvals[B.pn]).toEqual({ name: 'Budi', decision: 'pending' });
    expect(approvalProgress(r)).toEqual({ approved: 1, total: 3 });
  });

  it('pengaju yang bukan anggota ditambahkan sebagai approved', () => {
    const r = make([B, C], A);
    expect(Object.keys(r.approvals).sort()).toEqual([A.pn, B.pn, C.pn]);
    expect(r.approvals[A.pn].decision).toBe('approved');
  });

  it('PN ganda digabung dan PN kosong dibuang; pengaju sendirian langsung approved', () => {
    const r = createDeleteRequest([A, { pn: ` ${A.pn} `, name: 'Dobel' }, { pn: '  ', name: 'x' }], A, 't', T0, 'i');
    expect(Object.keys(r.approvals)).toEqual([A.pn]);
    expect(requestStatus(r, T0)).toBe('approved');
  });
});

describe('decide dan status', () => {
  it('semua setuju: approved; canExecute hanya pengaju', () => {
    let r = make();
    expect(requestStatus(r, at(HOUR))).toBe('pending');
    r = decide(r, B.pn, 'approved', at(HOUR));
    expect(requestStatus(r, at(HOUR))).toBe('pending');
    r = decide(r, C.pn, 'approved', at(2 * HOUR));
    expect(r.approvals[C.pn].decidedAt).toBe(at(2 * HOUR).toISOString());
    expect(requestStatus(r, at(3 * HOUR))).toBe('approved');
    expect(canExecute(r, A.pn, at(3 * HOUR))).toBe(true);
    expect(canExecute(r, B.pn, at(3 * HOUR))).toBe(false);
    expect(approvalProgress(r)).toEqual({ approved: 3, total: 3 });
  });

  it('satu penolakan membuat permintaan rejected dan tidak bisa dijalankan', () => {
    let r = decide(make(), B.pn, 'rejected', at(HOUR));
    r = decide(r, C.pn, 'approved', at(2 * HOUR));
    expect(requestStatus(r, at(3 * HOUR))).toBe('rejected');
    expect(r.approvals[C.pn].decision).toBe('pending'); // keputusan setelah rejected diabaikan
    expect(canExecute(r, A.pn, at(3 * HOUR))).toBe(false);
  });

  it('penolak tidak dapat mengubah keputusannya; yang sudah setuju masih dapat menolak saat pending', () => {
    const rejected = decide(make(), B.pn, 'rejected', at(HOUR));
    expect(decide(rejected, B.pn, 'approved', at(2 * HOUR))).toBe(rejected);
    const approved = decide(make(), B.pn, 'approved', at(HOUR));
    expect(requestStatus(decide(approved, B.pn, 'rejected', at(2 * HOUR)), at(2 * HOUR))).toBe('rejected');
  });

  it('bukan anggota: tidak berubah', () => {
    const r = make();
    expect(decide(r, '99999999', 'approved', at(HOUR))).toBe(r);
    expect(decide(r, '__proto__', 'approved', at(HOUR))).toBe(r);
    expect(decide(r, 'constructor', 'rejected', at(HOUR))).toBe(r);
  });

  it('kedaluwarsa: batas tepat belum kedaluwarsa, lewat 1 ms kedaluwarsa dan keputusan ditolak', () => {
    const r = make();
    const edge = at(DELETE_REQUEST_TTL_MS);
    expect(requestStatus(r, edge)).toBe('pending');
    const late = at(DELETE_REQUEST_TTL_MS + 1);
    expect(requestStatus(r, late)).toBe('expired');
    expect(decide(r, B.pn, 'approved', late)).toBe(r);
    expect(pendingFor(r, B.pn, late)).toBe(false);
  });

  it('semua setuju tetapi lewat batas waktu: expired, tidak bisa dijalankan', () => {
    let r = decide(make(), B.pn, 'approved', at(HOUR));
    r = decide(r, C.pn, 'approved', at(HOUR));
    expect(requestStatus(r, at(DELETE_REQUEST_TTL_MS))).toBe('approved');
    expect(requestStatus(r, at(DELETE_REQUEST_TTL_MS + 1))).toBe('expired');
    expect(canExecute(r, A.pn, at(DELETE_REQUEST_TTL_MS + 1))).toBe(false);
  });

  it('rejected tetap rejected setelah kedaluwarsa', () => {
    const r = decide(make(), B.pn, 'rejected', at(HOUR));
    expect(requestStatus(r, at(DELETE_REQUEST_TTL_MS * 2))).toBe('rejected');
  });

  it('pendingFor: hanya anggota yang belum memutuskan pada permintaan pending', () => {
    const r = make();
    expect(pendingFor(r, A.pn, at(HOUR))).toBe(false); // pengaju sudah approved
    expect(pendingFor(r, B.pn, at(HOUR))).toBe(true);
    expect(pendingFor(r, '99999999', at(HOUR))).toBe(false);
    expect(pendingFor(decide(r, B.pn, 'approved', at(HOUR)), B.pn, at(HOUR))).toBe(false);
    expect(pendingFor(decide(r, C.pn, 'rejected', at(HOUR)), B.pn, at(HOUR))).toBe(false);
  });
});

describe('normalizeDeleteRequest', () => {
  it('round-trip lewat JSON dan membuang entri rusak', () => {
    const r = decide(make(), B.pn, 'approved', at(HOUR));
    expect(normalizeDeleteRequest(JSON.parse(JSON.stringify(r)))).toEqual(r);
    const dirty = JSON.parse(JSON.stringify(r)) as Record<string, any>;
    dirty.approvals[C.pn].decision = 'mungkin';
    dirty.approvals['bad'] = 'bukan objek';
    const n = normalizeDeleteRequest(dirty);
    expect(n?.approvals[C.pn].decision).toBe('pending');
    expect(n?.approvals['bad']).toBeUndefined();
  });

  it('bentuk tidak valid menjadi null', () => {
    for (const v of [null, 5, 'x', [], {}, { id: 'a' }, { ...make(), expiresAt: 'bukan tanggal' }, { ...make(), approvals: {} }]) {
      expect(normalizeDeleteRequest(v)).toBeNull();
    }
  });
});

// ---------- Properti ----------

const pnArb = fc.stringMatching(/^[0-9]{8}$/);
const membersArb = fc
  .uniqueArray(pnArb, { minLength: 1, maxLength: 6 })
  .map((pns) => pns.map((pn, i) => ({ pn, name: `Nama ${i}` })));
const stepsArb = fc.array(
  fc.record({
    who: fc.nat(),
    decision: fc.constantFrom<'approved' | 'rejected'>('approved', 'rejected'),
    hours: fc.integer({ min: 0, max: 24 * 10 }),
  }),
  { maxLength: 12 },
);

/** Terapkan langkah acak; kembalikan permintaan akhir. Pemilihan anggota memakai indeks modulo. */
function run(members: { pn: string; name: string }[], steps: { who: number; decision: 'approved' | 'rejected'; hours: number }[]) {
  let r = createDeleteRequest(members, members[0], 'P', T0, 'id');
  for (const s of steps) r = decide(r, members[s.who % members.length].pn, s.decision, at(s.hours * HOUR));
  return r;
}

describe('properti persetujuan hapus', () => {
  const MS = 24 * HOUR * 20; // jauh melewati TTL

  it('approved hanya bila semua approved dan belum kedaluwarsa', () => {
    fc.assert(
      fc.property(membersArb, stepsArb, fc.integer({ min: 0, max: 24 * 20 }), (members, steps, nowH) => {
        const r = run(members, steps);
        const now = at(nowH * HOUR);
        const all = Object.values(r.approvals).every((a) => a.decision === 'approved');
        const expired = now.getTime() > Date.parse(r.expiresAt);
        expect(requestStatus(r, now) === 'approved').toBe(all && !expired);
        expect(canExecute(r, r.requesterPn, now)).toBe(requestStatus(r, now) === 'approved');
      }),
    );
  });

  it('satu rejected membuat status rejected pada waktu mana pun', () => {
    fc.assert(
      fc.property(membersArb, stepsArb, fc.integer({ min: 0, max: MS / HOUR }), (members, steps, nowH) => {
        const r = run(members, steps);
        if (Object.values(r.approvals).some((a) => a.decision === 'rejected')) {
          expect(requestStatus(r, at(nowH * HOUR))).toBe('rejected');
        }
      }),
    );
  });

  it('penolakan oleh anggota pada permintaan pending selalu menghasilkan rejected', () => {
    fc.assert(
      fc.property(membersArb, fc.nat(), fc.integer({ min: 0, max: 24 * 7 }), (members, who, h) => {
        const base = createDeleteRequest(members, members[0], 'P', T0, 'id');
        const pn = members[who % members.length].pn;
        const after = decide(base, pn, 'rejected', at(h * HOUR));
        // Permintaan sendirian sudah approved penuh: tidak ada yang diubah.
        const expected = requestStatus(base, at(h * HOUR)) === 'approved' ? 'approved' : 'rejected';
        expect(requestStatus(after, at(h * HOUR))).toBe(expected);
      }),
    );
  });

  it('tanpa penolakan: expired tepat setelah expiresAt, bukan sebelumnya', () => {
    fc.assert(
      fc.property(membersArb, fc.integer({ min: -1000, max: 1000 }), (members, delta) => {
        const r = createDeleteRequest(members, members[0], 'P', T0, 'id');
        const now = at(DELETE_REQUEST_TTL_MS + delta);
        expect(requestStatus(r, now) === 'expired').toBe(delta > 0);
      }),
    );
  });

  it('decide idempoten dan tidak mengubah masukan', () => {
    fc.assert(
      fc.property(
        membersArb,
        stepsArb,
        fc.nat(),
        fc.constantFrom<'approved' | 'rejected'>('approved', 'rejected'),
        fc.integer({ min: 0, max: 24 * 10 }),
        (members, steps, who, decision, h) => {
          const r = run(members, steps);
          const snapshot = JSON.stringify(r);
          const pn = members[who % members.length].pn;
          const once = decide(r, pn, decision, at(h * HOUR));
          expect(JSON.stringify(r)).toBe(snapshot);
          const twice = decide(once, pn, decision, at(h * HOUR));
          expect(twice).toEqual(once);
        },
      ),
    );
  });

  it('progress konsisten dengan keputusan', () => {
    fc.assert(
      fc.property(membersArb, stepsArb, (members, steps) => {
        const r = run(members, steps);
        const p = approvalProgress(r);
        expect(p.total).toBe(Object.keys(r.approvals).length);
        expect(p.approved).toBe(Object.values(r.approvals).filter((a) => a.decision === 'approved').length);
        expect(p.approved).toBeGreaterThanOrEqual(0);
        expect(p.approved).toBeLessThanOrEqual(p.total);
        const full: DeleteRequest = {
          ...r,
          approvals: Object.fromEntries(Object.entries(r.approvals).map(([k, v]) => [k, { ...v, decision: 'approved' as const }])),
        };
        expect(approvalProgress(full).approved).toBe(p.total);
      }),
    );
  });
});
