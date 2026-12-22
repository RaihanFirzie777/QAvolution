import fc from 'fast-check';
import {
  configErrorKey,
  findDemandFieldId,
  findNamedFieldId,
  findSquadFieldId,
  nearFieldNames,
  normalizeFieldName,
  resolveTicketConfig,
} from '../defectJiraDiscovery';
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import { ticketConfigState, type TicketConfig } from '../defectTicket';

const RUNS = { numRuns: 100 };

const base: TicketConfig = {
  issueTypeName: 'Defect Task',
  squadFieldId: '',
  demandFieldId: null,
  workingMonthsFieldId: null,
  priorityNames: ['Highest', 'Critical', 'Medium', 'Low'],
  extraFields: {},
};

const word = fc.stringMatching(/^[A-Za-z][A-Za-z0-9]{0,8}$/);
const nonBlank = fc.stringMatching(/^[A-Za-z0-9_]{1,12}$/);
const namedArb = fc.record({ id: nonBlank, name: fc.string({ maxLength: 20 }) });
const casing = (s: string, flags: boolean[]): string =>
  [...s].map((c, i) => (flags[i % flags.length] ? c.toUpperCase() : c.toLowerCase())).join('');

describe('defectJiraDiscovery examples', () => {
  it('findSquadFieldId prefers configured, then exact "Squad BRImo", then partial, then null', () => {
    const fields = [
      { id: 'a', name: 'Squad Lead' },
      { id: 'b', name: '  squad   BRImo ' },
    ];
    expect(findSquadFieldId(fields, ' customfield_1 ')).toBe('customfield_1');
    expect(findSquadFieldId(fields, '')).toBe('b');
    expect(findSquadFieldId([fields[0]], '')).toBe('a');
    expect(findSquadFieldId([{ id: 'z', name: 'Sprint' }], '  ')).toBeNull();
  });

  it('resolveTicketConfig reports reasons and fills config', () => {
    expect(resolveTicketConfig([], [], { ...base, issueTypeName: ' ' })).toEqual({
      ok: false,
      reason: 'issueTypeMissing',
    });
    expect(resolveTicketConfig([{ id: 'x', name: 'Sprint' }], [], base)).toEqual({
      ok: false,
      reason: 'squadNotFound',
    });
    const r = resolveTicketConfig([{ id: 'customfield_9', name: 'Squad BRImo' }], [{ id: '1', name: 'Low' }], base);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.squadFieldId).toBe('customfield_9');
      // Priority = nama dari Jira apa adanya (tanpa pemetaan label).
      expect(r.config.priorityNames).toEqual(['Low']);
    }
    const empty = resolveTicketConfig([{ id: 'customfield_9', name: 'Squad BRImo' }], [], base);
    expect(empty.ok && empty.config.priorityNames).toEqual(['Highest', 'Critical', 'Medium', 'Low']);
    const custom = resolveTicketConfig(
      [{ id: 'customfield_9', name: 'Squad BRImo' }],
      [
        { id: '1', name: ' Medium Effort - Medium Value ' },
        { id: '2', name: '' },
        { id: '3', name: 'Medium Effort - Medium Value' },
        { id: '4', name: 'Urgent' },
      ],
      base,
    );
    expect(custom.ok && custom.config.priorityNames).toEqual(['Medium Effort - Medium Value', 'Urgent']);
  });

  it('findNamedFieldId: configured, exact name, fallback, null', () => {
    const fields = [
      { id: 'a', name: 'Demand Metodologi' },
      { id: 'b', name: '  demand   METODOLOGI pengembangan ' },
    ];
    const t = 'Demand Metodologi Pengembangan';
    expect(findNamedFieldId(fields, t, ' cf_1 ', 'fb')).toBe('cf_1');
    expect(findNamedFieldId(fields, t, '', 'fb')).toBe('b');
    expect(findNamedFieldId([fields[0]], t, '', 'fb')).toBe('fb');
    expect(findNamedFieldId([fields[0]], t, '')).toBeNull();
    expect(findNamedFieldId([], t, '  ', '')).toBeNull();
  });

  it('resolveTicketConfig fills Demand and Working Months, and does not fail when absent', () => {
    const squad = { id: 'customfield_9', name: 'Squad BRImo' };
    const none = resolveTicketConfig([squad], [], base);
    expect(none.ok).toBe(true);
    if (none.ok) {
      expect(none.config.demandFieldId).toBeNull();
      expect(none.config.workingMonthsFieldId).toBe('customfield_11904');
    }
    const found = resolveTicketConfig(
      [squad, { id: 'cf_d', name: 'Demand Metodologi Pengembangan' }, { id: 'cf_w', name: 'Working Months' }],
      [],
      base,
    );
    expect(found.ok && found.config.demandFieldId).toBe('cf_d');
    expect(found.ok && found.config.workingMonthsFieldId).toBe('cf_w');
    const cfg = resolveTicketConfig([squad], [], { ...base, demandFieldId: ' cf_x ', workingMonthsFieldId: 'cf_y' });
    expect(cfg.ok && cfg.config.demandFieldId).toBe('cf_x');
    expect(cfg.ok && cfg.config.workingMonthsFieldId).toBe('cf_y');
  });

  it('ticketConfigState', () => {
    const full: TicketConfig = { ...base, squadFieldId: 's' };
    expect(ticketConfigState({ loading: false, failed: false, config: null })).toBe('idle');
    expect(ticketConfigState({ loading: true, failed: false, config: null })).toBe('loading');
    expect(ticketConfigState({ loading: false, failed: true, config: null })).toBe('error');
    expect(ticketConfigState({ loading: false, failed: false, config: full })).toBe('ready');
    expect(ticketConfigState({ loading: false, failed: false, config: base })).toBe('idle');
  });
});

describe('findDemandFieldId examples', () => {
  const sq = { id: 'cf_s', name: 'Squad BRImo' };
  it('matches the Indonesian name, the English name, and differing spacing/punctuation', () => {
    expect(findDemandFieldId([sq, { id: 'cf_1', name: 'Demand Metodologi Pengembangan' }], '')).toBe('cf_1');
    expect(findDemandFieldId([sq, { id: 'cf_2', name: 'Development Methodology Demand' }], '')).toBe('cf_2');
    expect(findDemandFieldId([sq, { id: 'cf_3', name: 'Demand - Metodologi  Pengembangan' }], '')).toBe('cf_3');
  });
  it('matches through clauseNames', () => {
    const fields = [sq, { id: 'cf_4', name: 'Something Else', clauseNames: ['cf[10400]', 'Demand Metodologi Pengembangan'] }];
    expect(findDemandFieldId(fields, '')).toBe('cf_4');
  });
  it('configured wins over any match', () => {
    expect(findDemandFieldId([{ id: 'cf_1', name: 'Demand Metodologi Pengembangan' }], ' cf_x ')).toBe('cf_x');
  });
  it('loose match picks a single field and returns null when ambiguous', () => {
    expect(findDemandFieldId([{ id: 'cf_5', name: 'Demand (Metodologi) Baru' }], '')).toBe('cf_5');
    const two = [
      { id: 'a', name: 'Demand Metodologi Baru' },
      { id: 'b', name: 'Demand Methodology Lama' },
    ];
    expect(findDemandFieldId(two, '')).toBeNull();
  });
  it('returns null when absent and resolveTicketConfig reports near names', () => {
    const fields = [sq, { id: 'x', name: 'Demand Planning' }, { id: 'y', name: 'Metodologi Uji' }, { id: 'z', name: 'Sprint' }];
    expect(findDemandFieldId(fields, '')).toBeNull();
    expect(nearFieldNames(fields)).toEqual(['Demand Planning', 'Metodologi Uji']);
    expect(nearFieldNames(fields, 1)).toEqual(['Demand Planning']);
    const r = resolveTicketConfig(fields, [], base);
    expect(r.ok && r.config.demandFieldId).toBeNull();
    expect(r.ok && r.config.demandNearNames).toEqual(['Demand Planning', 'Metodologi Uji']);
    const found = resolveTicketConfig([sq, { id: 'd', name: 'Development Methodology Demand' }], [], base);
    expect(found.ok && found.config.demandFieldId).toBe('d');
    expect(found.ok && found.config.demandNearNames).toEqual([]);
  });
  it('normalizeFieldName keeps only a-z0-9', () => {
    expect(normalizeFieldName(' Démand - Metodologi_1 ')).toBe('demandmetodologi1');
  });
});

describe('configErrorKey', () => {
  it('maps discovery failures to user-facing keys', () => {
    expect(configErrorKey('squadNotFound')).toBe('defect.ticket.config.squadNotFound');
    expect(configErrorKey('issueTypeMissing')).toBe('defect.ticket.config.failed');
    expect(configErrorKey({ kind: 'network' }, 'x')).toBe('defect.ticket.config.network');
    expect(configErrorKey({ kind: 'http', status: 401, duplicateTitle: false }, 'x')).toBe('defect.ticket.config.pat');
    expect(configErrorKey({ kind: 'http', status: 401, duplicateTitle: false }, JIRA_CLIENT_MESSAGES.patMissing)).toBe(
      'defect.ticket.config.pat',
    );
    expect(configErrorKey({ kind: 'bad_response' }, 'x')).toBe('defect.ticket.config.failed');
  });
});

describe('defectJiraDiscovery properties', () => {
  // Validates: Requirements 17.14, 17.14a
  it('explicit values always win', () => {
    fc.assert(
      fc.property(fc.array(namedArb, { maxLength: 6 }), nonBlank, fc.constantFrom('', ' '), (items, cfg, pad) => {
        expect(findSquadFieldId(items, `${pad}${cfg}${pad}`)).toBe(cfg);
      }),
      RUNS,
    );
  });

  // Validates: Requirements 21.2, 19.5
  it('findNamedFieldId: configured wins, name match ignores case, fallback only without a match', () => {
    fc.assert(
      fc.property(
        fc.array(namedArb, { maxLength: 6 }),
        nonBlank,
        nonBlank,
        nonBlank,
        word,
        fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }),
        fc.constantFrom('', ' '),
        (items, cfg, fb, id, target, flags, pad) => {
          // Configured menang atas nama dan fallback.
          const withMatch = [...items, { id, name: casing(target, flags) }];
          expect(findNamedFieldId(withMatch, target, `${pad}${cfg}${pad}`, fb)).toBe(cfg);
          // Tanpa configured: nama sama persis (tak peka huruf besar) menang atas fallback.
          const found = findNamedFieldId(withMatch, target, pad, fb);
          const first = withMatch.find((f) => normalizeFieldName(f.name) === normalizeFieldName(target));
          expect(found).toBe(first?.id);
          // Tanpa kecocokan: fallback bila ada, selain itu null.
          const others = items.filter((f) => normalizeFieldName(f.name) !== normalizeFieldName(target));
          expect(findNamedFieldId(others, target, pad, fb)).toBe(fb);
          expect(findNamedFieldId(others, target, pad)).toBeNull();
        },
      ),
      RUNS,
    );
  });

  // Validates: Requirements 17.14a
  it('squad not found yields an error', () => {
    fc.assert(
      fc.property(fc.array(fc.record({ id: nonBlank, name: word }), { maxLength: 6 }), (items) => {
        const fields = items.filter((f) => !f.name.toLowerCase().includes('squad'));
        expect(findSquadFieldId(fields, '')).toBeNull();
        expect(resolveTicketConfig(fields, [], base)).toEqual({ ok: false, reason: 'squadNotFound' });
      }),
      RUNS,
    );
  });

  // Validates: Requirements 17.14, 17.14a, 17.14b
  it('ok result has a non-empty squadFieldId and unique, non-empty Priority names (Jira order kept)', () => {
    fc.assert(
      fc.property(
        fc.array(namedArb, { maxLength: 6 }),
        fc.array(namedArb, { maxLength: 6 }),
        fc.constantFrom('', 'customfield_5'),
        (fields, priorities, squad) => {
          const r = resolveTicketConfig(fields, priorities, { ...base, squadFieldId: squad });
          if (r.ok) {
            expect(r.config.squadFieldId.trim()).not.toBe('');
            const names = r.config.priorityNames;
            expect(names.length).toBeGreaterThan(0);
            expect(new Set(names).size).toBe(names.length);
            expect(names.every((n) => n.trim() !== '' && n === n.trim())).toBe(true);
            const fromJira = priorities.map((x) => x.name.trim()).filter((n) => n !== '');
            if (fromJira.length > 0) expect(names).toEqual([...new Set(fromJira)]);
            else expect(names).toEqual(['Highest', 'Critical', 'Medium', 'Low']);
          }
        },
      ),
      RUNS,
    );
  });

  // Validates: Requirements 27
  it('findDemandFieldId: configured wins, result is a known id or null, never throws, ambiguity is not guessed', () => {
    const anyField = fc.record({
      id: nonBlank,
      name: fc.oneof(fc.string({ maxLength: 30 }), fc.constantFrom('Demand Metodologi Baru', 'Demand Methodology X', 'Demand')),
      clauseNames: fc.option(fc.array(fc.string({ maxLength: 20 }), { maxLength: 3 }), { nil: undefined }),
    });
    fc.assert(
      fc.property(fc.array(anyField, { maxLength: 8 }), nonBlank, fc.constantFrom('', ' '), (fields, cfg, pad) => {
        expect(findDemandFieldId(fields, `${pad}${cfg}${pad}`)).toBe(cfg);
        const r = findDemandFieldId(fields, pad);
        expect(r === null || fields.some((f) => f.id === r)).toBe(true);
        expect(() => nearFieldNames(fields)).not.toThrow();
        expect(nearFieldNames(fields).length).toBeLessThanOrEqual(3);
      }),
      RUNS,
    );
    fc.assert(
      fc.property(nonBlank, nonBlank, (a, b) => {
        fc.pre(a !== b);
        const two = [
          { id: a, name: 'Demand Metodologi Baru' },
          { id: b, name: 'Demand Methodology Lama' },
        ];
        expect(findDemandFieldId(two, '')).toBeNull();
      }),
      RUNS,
    );
  });
});
