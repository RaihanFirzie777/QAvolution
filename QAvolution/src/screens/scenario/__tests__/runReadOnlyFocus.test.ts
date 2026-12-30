// Phase 13 Part 2 task 84.1: fokus TC dari Detail Project, Mode_Baca untuk project Completed, stempel aktivitas,
// dan titik status per TC. Tes sumber (tanpa react-native-testing-library).
// Validates: Requirements 85.9, 86.1, 86.2, 86.3, 86.4, 87.5
import * as fs from 'fs';
import * as path from 'path';

import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const run = read('screens/scenario/ScenarioRunScreen.tsx');
const dropdown = read('components/RunTestCaseDropdown.tsx');
const flow = read('screens/scenario/ScenarioFlow.tsx');
const nav = read('navigation/MainTabNavigator.tsx');

function fnBody(src: string, signature: string): string {
  const start = src.indexOf(signature);
  expect(start).toBeGreaterThan(-1);
  return (src.slice(start).match(/^[\s\S]*?\r?\n {2}\}\r?\n/) ?? [''])[0];
}

describe('focusTcId (Requirement 86.1)', () => {
  it('Detail Project meneruskan tcId lewat navigator dan flow ke layar run', () => {
    expect(nav).toContain("step === 'run' && tcId ? { step, projectId: id, focusTcId: tcId } : { step, projectId: id }");
    expect(flow).toMatch(/focusTcId\?: string/);
    expect(flow).toContain('focusTcId={flow.focusTcId}');
    expect(run).toMatch(/focusTcId\?: string;/);
  });

  it('TC fokus terbuka sejak render pertama dan digulir sekali lewat onLayout', () => {
    expect(run).toContain('const [openId, setOpenId] = useState<string | null>(focusTcId ?? null);');
    expect(run).toMatch(/return tc\.id === focusTcId \? \(\s*<View key=\{tc\.id\} onLayout=\{\(e\) => scrollToFocus\(e\.nativeEvent\.layout\.y\)\}>/);
    const scroll = fnBody(run, 'function scrollToFocus(');
    expect(scroll).toMatch(/if \(focusScrolledRef\.current\) return;\s*focusScrolledRef\.current = true;/);
    expect(scroll).toContain('coachScroll.scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true })');
    // Filter mulai dari Semua dan pencarian kosong, jadi TC fokus selalu tampil.
    expect(run).toContain("useState<TcStatusFilter>('all')");
    expect(run).toContain("const [query, setQuery] = useState('');");
  });
});

describe('Mode_Baca (Requirement 86.2 sampai 86.4)', () => {
  it('aktif untuk project Completed, dihitung sebelum return awal', () => {
    expect(run).toContain("const readOnly = project?.status === 'Completed';");
    expect(run.indexOf('const readOnly =')).toBeLessThan(run.indexOf('if (!project) {'));
  });

  it('menyembunyikan Open App, Done, field folder, Kirim Semua, dan notice kirim; menampilkan Tag sc.run.readOnly', () => {
    expect(run).toMatch(/\{readOnly \? \(\s*<Tag label=\{t\('sc\.run\.readOnly'\)\} tone="neutral" \/>\s*\) : \(\s*<View style=\{s\.headerActions\}>\s*<Button\s+label=\{t\('sc\.run\.reopen'\)\}/);
    expect(run).toContain('{!hasScPage && !readOnly ? (');
    expect(run).toContain('{testCases.length > 0 && !readOnly ? (');
    expect(run).toContain('{excludedCount > 0 && !readOnly ? (');
    expect(run).toContain('{sendError !== null && !readOnly && <Notice');
    expect(run).toContain('readOnly={readOnly}');
  });

  it('dropdown Mode_Baca tanpa pilihan status, tambah/hapus evidence, dan Kirim; evidence tetap bisa dibuka', () => {
    expect(dropdown).toMatch(/readOnly\?: boolean;/);
    expect(dropdown).toContain('readOnly = false,');
    expect(dropdown).toMatch(/\{readOnly \? null : \(\s*<View style=\{s\.fieldRow\}>\s*<Txt variant="label">\{t\('ws\.tc\.status'\)\}<\/Txt>/);
    expect(dropdown).toMatch(/\{readOnly \? null : \(\s*<View style=\{s\.buttonRow\}>\s*<Button\s+label="Tambah evidence"/);
    expect(dropdown).toContain('{addOpen && !readOnly ? (');
    expect(dropdown).toContain('{onSend && !readOnly ? (');
    expect(dropdown).toMatch(/onPress=\{onOpenEvidence \? \(\) => onOpenEvidence\(item\) : undefined\}/);
    // Jumlah state lokal tidak berubah.
    expect([...dropdown.matchAll(/= useState[^(]*\(/g)]).toHaveLength(3);
  });

  it('aksi layar ditolak di Mode_Baca', () => {
    expect(fnBody(run, 'function setResult(')).toContain('if (readOnlyRef.current) return;');
    expect(fnBody(run, 'async function addEvidence(')).toMatch(/^async function addEvidence\([^)]*\) \{\s*if \(readOnlyRef\.current\) return;/);
    expect(fnBody(run, 'async function removeEvidence(')).toMatch(/^async function removeEvidence\([^)]*\) \{\s*if \(readOnlyRef\.current\) return;/);
  });

  it('back langsung keluar tanpa pop-up (Requirement 86.3)', () => {
    const leave = run.slice(run.indexOf('function requestLeave('), run.indexOf('Alert.alert('));
    expect(leave).toMatch(/if \(readOnlyRef\.current\) \{\s*leaveNow\(\);\s*return false;\s*\}/);
    expect(leave.indexOf('readOnlyRef.current')).toBeLessThan(leave.indexOf('leaveDecision('));
    expect(run).toContain('if (leavingRef.current || readOnlyRef.current) return false;');
  });
});

describe('stempel aktivitas (Requirement 85.9)', () => {
  it('status, tambah evidence, dan hapus evidence menstempel lewat stampEntry dengan PN dan nama tester', () => {
    expect(run).toContain("import { stampEntry, type ActivityBy } from '../../utils/recentActivity';");
    const stamp = fnBody(run, 'function stamp(');
    expect(stamp).toContain('const by: ActivityBy = { pn: session.personalNumber, name: testerDisplayName };');
    expect(stamp).toContain('return stampEntry(entry, by, new Date());');
    expect(run).toContain('commitEntry(tcId, stamp({ ...entryFor(tcId), result: value }));');
    expect(run).toContain('commitEntry(tcId, stamp({ ...entry, evidence: rows.flatMap((row) => row.items) }));');
    expect(run).toContain('commitEntry(tcId, stamp({ ...entry, evidence: entry.evidence.filter((e) => e.id !== evidenceId) }));');
    expect(run.match(/stamp\(\{/g)).toHaveLength(3);
  });

  it('hasil yang diadopsi dari halaman SC tidak distempel', () => {
    const adopt = run.slice(run.indexOf('const storedDraft = project?.draftResults;'), run.indexOf('const counterRef'));
    expect(adopt).toContain('adoptStoredStatuses(');
    expect(adopt).not.toMatch(/stamp/);
  });
});

describe('titik status (Requirement 87.5)', () => {
  it('titik 8x8 di kiri label dengan warna tema per status', () => {
    expect(dropdown).toContain('dot: { width: 8, height: 8, borderRadius: 4 },');
    expect(dropdown).toContain(
      "const dotColor = result === 'Pass' ? c.ok : result === 'Fail' ? c.danger : result === 'Blocked' ? c.warn : c.ink3;",
    );
    expect(dropdown.indexOf('<View style={[s.dot, { backgroundColor: dotColor }]} />')).toBeLessThan(
      dropdown.indexOf('formatTcLabel(index + 1, testCase.name)'),
    );
    expect(dropdown).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('kunci i18n Continue Testing', () => {
  const KEYS = [
    'sc.run.readOnly',
    'sc.run.search.open',
    'sc.run.search.ph',
    'sc.run.search.close',
    'sc.run.filter.all',
    'sc.run.filter.notYet',
    'sc.run.filter.pass',
    'sc.run.filter.fail',
    'sc.run.filter.blocked',
    'sc.run.filter.empty',
    'sc.run.filter.reset',
  ];

  it('ada di id dan en; jumlah chip memakai {n}', () => {
    for (const k of KEYS) {
      expect([k, typeof DICT.id[k]]).toEqual([k, 'string']);
      expect([k, typeof DICT.en[k]]).toEqual([k, 'string']);
    }
    for (const f of ['all', 'notYet', 'pass', 'fail', 'blocked']) {
      expect(DICT.id[`sc.run.filter.${f}`]).toContain('({n})');
      expect(DICT.en[`sc.run.filter.${f}`]).toContain('({n})');
    }
    expect(DICT.id['sc.run.search.ph']).toBe('Cari TC (misal: TC 04, Qita, whitelist)...');
  });

  it('setiap kunci dipakai layar (langsung atau lewat sc.run.filter.${f})', () => {
    for (const k of KEYS) {
      const used = run.includes(`'${k}'`) || (k.startsWith('sc.run.filter.') && !['sc.run.filter.empty', 'sc.run.filter.reset'].includes(k));
      expect([k, used]).toEqual([k, true]);
    }
    expect(run).toContain('t(`sc.run.filter.${f}`, { n: counts[f] })');
  });
});
