// Phase 10 Part 3 task 22.2: tes sumber ringan DefectTicketDetailModal (Requirement 19.4, 21.5).
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import locale from '../../../i18n/locales/defectTicketDetail';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/DefectTicketDetailModal.tsx'), 'utf8');

describe('DefectTicketDetailModal', () => {
  it('uses only t() keys that exist in id and en', () => {
    const keys = [...src.matchAll(/t\('(defect\.detail\.[^']+)'/g)].map((m) => m[1]);
    expect(JSON.stringify(locale)).not.toMatch(/\bSIT\b/);
    const dynamic = [...src.matchAll(/'(defect\.detail\.error\.[A-Za-z]+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThan(10);
    for (const k of [...keys, ...dynamic]) {
      expect(DICT.id[k]).toBeDefined();
      expect(DICT.en[k]).toBeDefined();
    }
    expect(Object.keys(locale.id).sort()).toEqual(Object.keys(locale.en).sort());
  });

  it('loads through listFields, resolveTicketConfig, and getIssueDetail', () => {
    expect(src).toMatch(/listFields\(\)/);
    expect(src).toMatch(/resolveTicketConfig\(/);
    expect(src).toMatch(/getIssueDetail\(\{ key: issueKey, extraFieldIds \}\)/);
    expect(src).toMatch(/toDetailView\(/);
  });

  it('is edge-to-edge with ModalFrame, BackGuard, and useBackClosable', () => {
    expect(src).toContain('<ModalFrame>');
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/<BackGuard onBack=\{onClose\}/);
    expect(src).toContain('statusBarTranslucent');
  });

  it('puts every value in a labelled ReadOnlyField in the requested order', () => {
    const order = [
      'titleField',
      'status',
      'priority',
      'squad',
      'demand',
      'workingMonths',
      'assignee',
      'reporter',
      'created',
      'updated',
      'description',
      'attachments',
    ];
    const positions = order.map((k) => src.indexOf(`<ReadOnlyField label={t('defect.detail.${k}')`));
    positions.forEach((p) => expect(p).toBeGreaterThan(-1));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    expect(src).not.toMatch(/<Row\b/);
    expect(src).toMatch(/<ReadOnlyField label=\{t\('defect\.detail\.description'\)\} value=\{v\.description\} multiline/);
  });

  it('keeps Status and Priority as colored Tags inside their fields', () => {
    expect(src).toMatch(/<Tag label=\{fieldOrDash\(v\.status\)\} tone=\{statusTone\(v\.status\)\}/);
    expect(src).toMatch(/<Tag label=\{fieldOrDash\(v\.priority\)\} tone=\{priorityTone\(v\.priority\)\}/);
  });

  it('wraps side-by-side pairs into one column on narrow screens', () => {
    expect(src).toMatch(/pairRow = \{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 \}/);
    expect(src).toMatch(/pairCell = \{ flex: 1, minWidth: 140 \}/);
    // Status+Priority, Assignee+Reporter, Created+Updated.
    expect(src.match(/<View style=\{pairRow\}>/g)).toHaveLength(3);
    expect(src.match(/<View style=\{pairCell\}>/g)).toHaveLength(6);
  });

  it('shows the key first, then the Jira button, then the body', () => {
    const key = src.search(/\{displayKey\}\s*<\/Txt>/);
    const button = src.indexOf("label={t('defect.detail.viewJira')}");
    const body = src.indexOf('{body}');
    expect(key).toBeGreaterThan(-1);
    expect(button).toBeGreaterThan(key);
    expect(body).toBeGreaterThan(button);
  });

  it('has the new field labels in id and en', () => {
    expect(locale.id['defect.detail.titleField']).toBe('Judul');
    expect(locale.en['defect.detail.titleField']).toBe('Title');
    expect(locale.id['defect.detail.status']).toBe('Status');
    expect(locale.en['defect.detail.status']).toBe('Status');
  });

  it('opens Jira only from the View Jira Ticket button and offers retry', () => {
    expect(src.match(/Linking\.openURL/g)).toHaveLength(1);
    expect(src).toMatch(/Linking\.openURL\(jiraBrowseUrl\(key\)\)/);
    expect(src.match(/openJira\(displayKey\)/g)).toHaveLength(1);
    expect(src).not.toMatch(/TextButton/);
    expect(src).toContain("'defect.detail.retry'");
    expect(src).toContain("label={t('defect.detail.viewJira')}");
    expect(locale.en['defect.detail.viewJira']).toBe('View Jira Ticket');
    expect(locale.id['defect.detail.viewJira']).toBe('Lihat Tiket di Jira');
  });

  it('leaves no "Buka di Jira" or "Open in Jira" text in the locale', () => {
    const all = JSON.stringify(locale);
    expect(all).not.toMatch(/Buka .*di Jira|Open .*in Jira/);
    expect(locale.id).not.toHaveProperty('defect.detail.openJira');
    expect(locale.en).not.toHaveProperty('defect.detail.openKey');
  });

  it('shows attachments through AttachmentGallery and opens AttachmentViewer on tap', () => {
    expect(src).toMatch(/<AttachmentGallery/);
    expect(src).toMatch(/attachments=\{v\.attachmentItems\}/);
    expect(src).toMatch(/onOpen=\{\(uri, name\) => setViewer\(\{ uri, name \}\)\}/);
    expect(src).toMatch(/<AttachmentViewer/);
    expect(src).not.toMatch(/v\.attachments\.map/);
  });

  it('downloads with a PAT loaded just in time and keeps it out of the view state', () => {
    expect(src).toMatch(/createAttachmentDownloader\(loadPatFn, downloadPort\)/);
    expect(src).not.toMatch(/Authorization|Bearer/);
    expect(src).not.toMatch(/useState<string/);
    expect(src).not.toMatch(/setPat/);
  });

  it('cleans the attachment cache and resets the viewer when closed or the key changes', () => {
    expect(src).toMatch(/cleanupRef\.current\(\[\]\)/);
    expect(src).toMatch(/setViewer\(null\)/);
    expect(src).toMatch(/\}, \[visible, issueKey\]\);/);
  });

  it('does not call Jira without a PAT and ignores stale responses', () => {
    const noPat = src.indexOf("setState({ phase: 'noPat' })");
    const client = src.indexOf('createJiraClient(loadPatFn');
    expect(noPat).toBeGreaterThan(-1);
    expect(client).toBeGreaterThan(noPat);
    expect(src).toMatch(/token !== tokenRef\.current/);
  });
});
