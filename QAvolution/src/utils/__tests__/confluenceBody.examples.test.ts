import {
  attachmentPlan,
  buildConfluenceStorageBody,
  datedPageTitle,
  formatPageDate,
  pageTitle,
  resultCell,
  tcNumber,
} from '../confluenceBody';
import { DEVICE_LABELS } from '../../constants/config';
import type { EvidenceItem, ProjectRun, RunResult, ScenarioTestCase } from '../../types/scenario';

const LABELS = DEVICE_LABELS;

function tc(over: Partial<ScenarioTestCase> = {}): ScenarioTestCase {
  return {
    id: 'tc1',
    projectId: 'p1',
    functionName: 'Login',
    name: 'Login Menggunakan Username dan Password Terdaftar',
    testData: 'Username\nPassword',
    steps: ['Masukkan Username dan Password', 'Klik Button "Login"'],
    expectedResult: 'Login Sukses',
    order: 1,
    ...over,
  };
}

function ev(over: Partial<EvidenceItem> = {}): EvidenceItem {
  return {
    id: 'e1',
    testCaseId: 'tc1',
    type: 'image',
    uri: 'file:///evidence/a.jpg',
    device: 'Huawei',
    capturedAt: '2025-01-01T00:00:00.000Z',
    ...over,
  };
}

function run(results: { id?: string; result: RunResult | null; evidence?: EvidenceItem[] }[]): ProjectRun {
  return {
    id: 'r1',
    projectId: 'p1',
    title: 'Proyek',
    productId: 'brimo',
    finishedAt: '2025-01-01T00:00:00.000Z',
    confirmedAt: '2025-01-01T00:00:00.000Z',
    testerPersonalNumber: '12345',
    testerDisplayName: null,
    results: results.map((r) => ({
      scenarioTestCaseId: r.id ?? 'tc1',
      result: r.result,
      evidence: r.evidence ?? [],
    })),
    pass: 0,
    fail: 0,
    blocked: 0,
    total: results.length,
    confluence: { status: 'none' } as unknown as ProjectRun['confluence'],
  };
}

function build(r: ProjectRun, cases: ScenarioTestCase[], jiraTestKeys?: Record<string, string>): string {
  return buildConfluenceStorageBody({ run: r, testCases: cases, deviceLabels: LABELS, jiraTestKeys });
}

const EXPAND = (inner: string) =>
  `<ac:structured-macro ac:name="expand"><ac:parameter ac:name="title">Click here to expand...</ac:parameter><ac:rich-text-body>${inner}</ac:rich-text-body></ac:structured-macro>`;
const IMG = (name: string) => `<p><ac:image ac:width="225"><ri:attachment ri:filename="${name}"/></ac:image></p>`;
const ROW = (l: string, v: string) => `<tr><td><strong>${l}</strong></td><td>${v}</td></tr>`;

describe('buildConfluenceStorageBody examples', () => {
  it('reproduces the user template (TC01, Test Jira key, Pass, three device rows); No. Test Case has no scenario title (Requirement 54.1); the Jira macro with the Test key follows "TC01 : " (Requirement 94.1)', () => {
    const body = build(
      run([
        {
          result: 'Pass',
          evidence: [
            ev({ id: 'a', device: 'Android', uri: 'file:///x/a.png' }),
            ev({ id: 'b', device: 'iOS', uri: 'file:///x/b.png' }),
            ev({ id: 'c', device: 'Huawei', uri: 'file:///x/c.png' }),
          ],
        },
      ]),
      [tc()],
      { tc1: 'SQABRIMO26-7385' },
    );
    const scenario = 'Login Menggunakan Username dan Password Terdaftar';
    // Heading ditulis sekali di depan, lalu satu TC menghasilkan satu section layout: "--copy begin--", tabel, "--copy end--".
    const expected =
      '<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>' +
      '<ac:layout><ac:layout-section ac:type="single"><ac:layout-cell>' +
      '<p><em>--copy begin--</em></p>' +
      '<table><tbody>' +
      ROW(
        'No. Test Case',
        'TC01 : <ac:structured-macro ac:name="jira" ac:schema-version="1"><ac:parameter ac:name="key">SQABRIMO26-7385</ac:parameter></ac:structured-macro>',
      ) +
      ROW('Function', 'Login') +
      ROW('Scenario', scenario) +
      ROW('Input Data', '<ul><li>Username</li><li>Password</li></ul>') +
      ROW('Steps', '<ol><li>Masukkan Username dan Password</li><li>Klik Button &quot;Login&quot;</li></ol>') +
      // Requirement 59.1: Expected Result berbentuk bullet seperti Input Data. Sebelumnya teks polos "Login Sukses".
      ROW('Expected Result', '<ul><li>Login Sukses</li></ul>') +
      ROW('Result', 'PASS | <s>FAILED</s>') +
      ROW('Screen Capture (Android)', EXPAND(IMG('TC01_Android_1.png'))) +
      ROW('Screen Capture (iOS)', EXPAND(IMG('TC01_iOS_2.png'))) +
      ROW('Screen Capture (Huawei)', EXPAND(IMG('TC01_Huawei_3.png'))) +
      '</tbody></table>' +
      '<p><em>--copy end--</em></p>' +
      '</ac:layout-cell></ac:layout-section></ac:layout>';
    expect(body).toBe(expected);
    expect(body).not.toContain('<th>');
  });

  it('wraps each test case in its own layout section with heading, copy begin, table and copy end', () => {
    const body = build(run([{ id: 'tc1', result: 'Pass' }, { id: 'tc2', result: 'Fail' }]), [
      tc(),
      tc({ id: 'tc2', order: 2, name: 'Logout' }),
    ]);
    // Heading halaman SC hanya sekali, di depan TC 01 (Requirement 27.1 dan 27.3). Tiap blok TC tidak memuat heading.
    const HEADING = '<p><strong>TEST SCENARIO DETAIL &amp; SCREEN CAPTURE</strong></p>';
    expect(body.startsWith(HEADING + '<ac:layout>')).toBe(true);
    expect(body.split(HEADING).length - 1).toBe(1);
    // Blok dipotong per <ac:layout>...</ac:layout>. Tidak ada layout bersarang, jadi pola non-greedy aman.
    const blocks = body.match(/<ac:layout>[\s\S]*?<\/ac:layout>/g) ?? [];
    expect(blocks).toHaveLength(2);
    expect(body.split('<ac:layout>').length - 1).toBe(2);
    expect(body.split('</ac:layout>').length - 1).toBe(2);
    for (const block of blocks) {
      expect(block.startsWith('<ac:layout><ac:layout-section ac:type="single"><ac:layout-cell><p><em>--copy begin--</em></p>')).toBe(true);
      expect(block.endsWith('<p><em>--copy end--</em></p></ac:layout-cell></ac:layout-section></ac:layout>')).toBe(true);
      expect(block).toContain('<p><em>--copy begin--</em></p><table><tbody>');
      // "--copy end--" berada di luar tabel: tepat sebelum </ac:layout-cell>, setelah </table>.
      expect(block.indexOf('</table>')).toBeLessThan(block.indexOf('--copy end--'));
    }
    expect(blocks[0]).toContain('TC01');
    expect(blocks[0]).not.toContain('Logout');
    expect(blocks[1]).toContain('TC02');
    expect(blocks[1]).toContain('Logout');
  });

  it('renders no Screen Capture rows for a run without evidence', () => {
    const body = build(run([{ result: 'Pass' }]), [tc()]);
    expect(body).not.toContain('Screen Capture');
    expect(body).toContain(ROW('Result', 'PASS | <s>FAILED</s>'));
  });

  // Format "TC01 - " diganti "TC01 : " oleh Requirement 58.1 (menggantikan 54.1). Judul scenario tetap tidak ada di sel ini.
  it('writes only "TC01 : " in No. Test Case and omits the Jira macro without jiraKey (Requirement 58.1 replaces the "TC01 - " form of 54.1; no scenario title in that cell)', () => {
    const body = build(run([{ result: 'Pass' }]), [tc()]);
    expect(body).toContain(ROW('No. Test Case', 'TC01 : '));
    expect(body).not.toContain('TC01 - ');
    expect(body).not.toContain('TC01 - Login');
    expect(body).not.toContain('TC01 : Login');
    expect(body).not.toContain('ac:name="jira"');
  });

  // Requirement 59.1: Expected Result memakai bullet yang sama dengan Input Data (satu <li> per baris).
  it('renders Expected Result as one bullet per non-blank line, "-" when empty (Requirement 59.1, same as Input Data)', () => {
    expect(build(run([{ result: 'Pass' }]), [tc({ expectedResult: 'Masuk beranda\nSaldo tampil' })])).toContain(
      ROW('Expected Result', '<ul><li>Masuk beranda</li><li>Saldo tampil</li></ul>'),
    );
    expect(build(run([{ result: 'Pass' }]), [tc({ expectedResult: 'a\r\n\r\nb\rc' })])).toContain(
      ROW('Expected Result', '<ul><li>a</li><li>b</li><li>c</li></ul>'),
    );
    expect(build(run([{ result: 'Pass' }]), [tc({ expectedResult: ' \n  ' })])).toContain(
      ROW('Expected Result', '-'),
    );
  });

  it('uses "-" for empty Input Data and ignores blank lines', () => {
    expect(build(run([{ result: 'Pass' }]), [tc({ testData: '' })])).toContain(ROW('Input Data', '-'));
    expect(build(run([{ result: 'Pass' }]), [tc({ testData: '\n  \n' })])).toContain(ROW('Input Data', '-'));
    expect(build(run([{ result: 'Pass' }]), [tc({ testData: 'a\n\nb\n' })])).toContain(
      ROW('Input Data', '<ul><li>a</li><li>b</li></ul>'),
    );
  });

  it('treats CRLF and CR as line breaks', () => {
    const body = build(run([{ result: 'Pass' }]), [tc({ testData: 'a\r\nb\rc', steps: ['x\r\ny', 'z\rw'] })]);
    expect(body).toContain(ROW('Input Data', '<ul><li>a</li><li>b</li><li>c</li></ul>'));
    expect(body).toContain(ROW('Steps', '<ol><li>x<br/>y</li><li>z<br/>w</li></ol>'));
  });

  it('renders Fail, Blocked and Not run Result cells', () => {
    expect(resultCell('Pass')).toBe('PASS | <s>FAILED</s>');
    expect(resultCell('Fail')).toBe('<s>PASS</s> | FAILED');
    expect(resultCell('Blocked')).toBe('<s>PASS</s> | <s>FAILED</s> \u2014 BLOCKED');
    expect(resultCell(null)).toBe('<s>PASS</s> | <s>FAILED</s> \u2014 NOT RUN');
    expect(build(run([{ result: 'Blocked' }]), [tc()])).toContain(
      ROW('Result', '<s>PASS</s> | <s>FAILED</s> \u2014 BLOCKED'),
    );
    expect(build(run([{ result: null }]), [tc()])).toContain(
      ROW('Result', '<s>PASS</s> | <s>FAILED</s> \u2014 NOT RUN'),
    );
  });

  it('places images and videos of one device in one paragraph inside its expand so they sit side by side (Requirement 51; the old one-paragraph-per-capture layout stacked them vertically, so this expectation was changed) and only creates rows for used devices', () => {
    const body = build(
      run([
        {
          result: 'Pass',
          evidence: [
            ev({ id: 'a', device: 'iOS', uri: 'file:///x/a.png' }),
            ev({ id: 'b', device: 'iOS', type: 'video', uri: 'file:///x/b.mov' }),
          ],
        },
      ]),
      [tc()],
    );
    expect(body).toContain(
      ROW(
        'Screen Capture (iOS)',
        EXPAND(
          '<p><ac:image ac:width="225"><ri:attachment ri:filename="TC01_iOS_1.png"/></ac:image> ' +
            '<ac:link><ri:attachment ri:filename="TC01_iOS_2.mov"/></ac:link></p>',
        ),
      ),
    );
    expect(body).not.toContain('Screen Capture (Android)');
    expect(body).not.toContain('Screen Capture (Huawei)');
    expect(body.match(/Screen Capture \(/g)).toHaveLength(1);
  });

  it('keeps "-" in a used device row that has no evidence for this test case', () => {
    const body = build(
      run([
        { id: 'tc1', result: 'Pass', evidence: [ev({ device: 'Android' })] },
        { id: 'tc2', result: 'Pass', evidence: [ev({ id: 'e2', testCaseId: 'tc2', device: 'Huawei' })] },
      ]),
      [tc(), tc({ id: 'tc2', order: 2 })],
    );
    expect(body).toContain(ROW('Screen Capture (Huawei)', EXPAND('<p>-</p>')));
    expect(body).toContain(ROW('Screen Capture (Android)', EXPAND('<p>-</p>')));
  });

  it('gives evidence with a device outside the catalog its own row after catalog devices', () => {
    const body = build(
      run([
        {
          result: 'Pass',
          evidence: [ev({ id: 's', device: 'Samsung' }), ev({ id: 'h', device: 'Huawei' })],
        },
      ]),
      [tc()],
    );
    expect(body).toContain(
      ROW(
        'Screen Capture (Samsung)',
        EXPAND(
          '<p><ac:image ac:width="225"><ri:attachment ri:filename="TC01_Samsung_1.jpg"/></ac:image></p>',
        ),
      ),
    );
    expect(body.indexOf('Screen Capture (Huawei)')).toBeLessThan(body.indexOf('Screen Capture (Samsung)'));
    expect(body.match(/ri:filename=/g)).toHaveLength(2);
  });
  it('numbers TC99 and TC100', () => {
    expect(tcNumber(1)).toBe('TC01');
    expect(tcNumber(99)).toBe('TC99');
    expect(tcNumber(100)).toBe('TC100');
    const cases: ScenarioTestCase[] = [];
    const results: { id: string; result: RunResult }[] = [];
    for (let i = 1; i <= 100; i++) {
      cases.push(tc({ id: `t${i}`, order: i }));
      results.push({ id: `t${i}`, result: 'Pass' });
    }
    const body = build(run(results), cases);
    // Requirement 58.1: format nomor TC di sel No. Test Case sekarang "TCxx : " (sebelumnya "TCxx - ").
    expect(body).toContain('<td><strong>No. Test Case</strong></td><td>TC99 : ');
    expect(body).toContain('<td><strong>No. Test Case</strong></td><td>TC100 : ');
    expect(body.match(/<table>/g)).toHaveLength(100);
  });

  it('renders a placeholder table for a missing test case; No. Test Case is only "TC01 : " (Requirement 58.1), the placeholder stays in the other fields', () => {
    const body = build(run([{ id: 'ghost', result: 'Pass' }]), [tc()]);
    const missing = '(test case tidak ditemukan)';
    expect(body).toContain(ROW('No. Test Case', 'TC01 : '));
    expect(body).toContain(ROW('Function', missing));
    expect(body).toContain(ROW('Steps', missing));
    expect(body.match(/<table>/g)).toHaveLength(1);
  });

  it('escapes user text', () => {
    const body = build(run([{ result: 'Pass' }]), [tc({ functionName: 'A & <B>' })]);
    expect(body).toContain(ROW('Function', 'A &amp; &lt;B&gt;'));
  });
});

describe('page date and titles', () => {
  it('formats a fixed local date independent of the machine time zone', () => {
    const iso = new Date(2025, 2, 7, 9, 5).toISOString();
    expect(formatPageDate(iso)).toBe('07 Mar 2025 09:05');
    expect(formatPageDate(new Date(2024, 4, 31, 23, 59).toISOString())).toBe('31 Mei 2024 23:59');
    expect(formatPageDate(new Date(2024, 11, 1, 0, 0).toISOString())).toBe('01 Des 2024 00:00');
  });

  it('returns the input for an invalid date', () => {
    expect(formatPageDate('bukan tanggal')).toBe('bukan tanggal');
  });

  it('builds pageTitle and datedPageTitle', () => {
    expect(pageTitle('  Login Flow  ')).toBe('SC - Login Flow');
    const iso = new Date(2025, 2, 7, 9, 5).toISOString();
    expect(datedPageTitle(' Login Flow ', iso)).toBe('SC - Login Flow (07 Mar 2025 09:05)');
  });
});

describe('attachmentPlan content types', () => {
  function plan(uri: string, type: 'image' | 'video') {
    const [item] = attachmentPlan(run([{ result: 'Pass', evidence: [ev({ uri, type })] }]));
    return item;
  }

  it('maps known extensions', () => {
    expect(plan('file:///a/x.jpg', 'image')).toMatchObject({ filename: 'TC01_Huawei_1.jpg', contentType: 'image/jpeg' });
    expect(plan('file:///a/x.JPEG', 'image')).toMatchObject({ filename: 'TC01_Huawei_1.jpeg', contentType: 'image/jpeg' });
    expect(plan('file:///a/x.png', 'image').contentType).toBe('image/png');
    expect(plan('file:///a/x.heic', 'image').contentType).toBe('image/heic');
    expect(plan('file:///a/x.webp', 'image')).toMatchObject({ filename: 'TC01_Huawei_1.webp', contentType: 'image/webp' });
    expect(plan('file:///a/x.gif', 'image').contentType).toBe('image/gif');
    expect(plan('file:///a/x.bmp', 'image').contentType).toBe('image/bmp');
    expect(plan('file:///a/x.mp4', 'video').contentType).toBe('video/mp4');
    expect(plan('file:///a/x.mov', 'video').contentType).toBe('video/quicktime');
  });

  it('falls back by kind for unknown or missing extensions', () => {
    expect(plan('file:///a/x.mkv', 'video').contentType).toBe('video/mp4');
    expect(plan('file:///a/noext', 'image')).toMatchObject({ filename: 'TC01_Huawei_1.jpg', contentType: 'image/jpeg' });
    expect(plan('file:///a/noext', 'video')).toMatchObject({ filename: 'TC01_Huawei_1.mp4', contentType: 'video/mp4' });
  });

  it('counts evidence per test case and sanitizes the device', () => {
    const items = attachmentPlan(
      run([
        { id: 'a', result: 'Pass', evidence: [ev({ device: 'Galaxy Fold!' }), ev({ id: 'e2', device: '###' })] },
        { id: 'b', result: 'Pass', evidence: [ev({ id: 'e3', device: 'iOS' })] },
      ]),
    );
    expect(items.map((i) => i.filename)).toEqual([
      'TC01_GalaxyFold_1.jpg',
      'TC01_Device_2.jpg',
      'TC02_iOS_1.jpg',
    ]);
  });
});

describe('evidence image sizing', () => {
  it('writes ac:width="225" on ac:image and never ac:height', () => {
    const body = build(run([{ result: 'Pass', evidence: [ev()] }]), [tc()]);
    const images = body.match(/<ac:image\b[^>]*>/g) ?? [];
    expect(images.length).toBeGreaterThan(0);
    for (const tag of images) {
      expect(tag).toContain('ac:width="225"');
      expect(tag).not.toContain('ac:height');
    }
  });
});
