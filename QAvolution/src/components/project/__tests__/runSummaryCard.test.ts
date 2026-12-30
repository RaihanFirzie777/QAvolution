import * as fs from 'fs';
import * as path from 'path';

// Phase 13 task 72.1: Tes_Sumber Kartu_Ringkasan_Run (Requirement 73.2 sampai 73.4, 73.8, 73.9, 81.3).

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const card = read('components/project/RunSummaryCard.tsx');

describe('RunSummaryCard', () => {
  it('memakai fungsi murni projectSummary untuk persen, segmen, dan aksi footer', () => {
    expect(card).toMatch(/import \{ executedPercent, runFooterAction, runSegments \} from '\.\.\/\.\.\/utils\/projectSummary'/);
    expect(card).toContain('executedPercent(progress)');
    expect(card).toContain('runSegments(progress)');
    expect(card).toContain(
      'runFooterAction({ isPreview, status: run.confluence.status, scPageUrl, hasSession: session !== null })',
    );
  });

  it('progress bar bertumpuk Pass, Fail, Blocked di atas track c.line dengan peran progressbar', () => {
    expect(card).toMatch(/backgroundColor: c\.line/);
    expect(card).toContain('accessibilityRole="progressbar"');
    expect(card).toContain("accessibilityLabel={t('pd.summary.a11y')}");
    expect(card).toContain('accessibilityValue={{ min: 0, max: 100, now: pct }}');
    const order = ['width: `${seg.pass}%`, backgroundColor: c.ok', 'width: `${seg.fail}%`, backgroundColor: c.danger', 'width: `${seg.blocked}%`, backgroundColor: c.warn'].map(
      (k) => card.indexOf(k),
    );
    order.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('lima kolom berurutan Pass, Fail, Blocked, Not yet, Total dengan warna label masing-masing', () => {
    const order = [
      "{ key: 'result.Pass', value: progress.pass, color: c.ok }",
      "{ key: 'result.Fail', value: progress.fail, color: c.danger }",
      "{ key: 'result.Blocked', value: progress.blocked, color: c.warn }",
      "{ key: 'dash.statNotYet', value: progress.notRecorded, color: c.ink3 }",
      "{ key: 'hist.total', value: progress.total, color: c.ink }",
    ].map((k) => card.indexOf(k));
    order.forEach((i) => expect(i).toBeGreaterThan(-1));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(card).toMatch(/<Txt variant="h2"/);
    expect(card).not.toMatch(/['"]Not yet['"]/);
  });

  it('footer: persen eksekusi di kiri lalu aksi; pembatas sebelum footer', () => {
    expect(card.indexOf('<Divider />')).toBeLessThan(card.indexOf("t('pd.summary.executed', { n: pct })"));
    expect(card).toContain("t('pd.summary.viewConfluence')");
    expect(card).toContain("t('hist.open')");
    expect(card).toContain("t('hist.send')");
    expect(card).toContain("t('hist.resend')");
    expect(card).toContain("t('hist.noSession')");
  });

  it('membuka link dan kirim dengan galat ditangani, run pratinjau tidak mengirim', () => {
    expect(card).toContain("setMessage({ text: 'hist.openLinkFailed', local: true })");
    expect(card).toContain('if (!session || isPreview) return;');
    expect(card).toContain('publishRun(run.id, session)');
    expect(card).toContain('retryPublish(run.id, session)');
    expect(card).toContain('tm(message.text)');
    expect(card).toContain('<ErrorText text={tm(run.confluence.lastError)} />');
  });

  it('warna dari tema saja, tanpa hex dan tanpa Alert', () => {
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(card).not.toMatch(/\bAlert\b/);
    expect(card).not.toMatch(/constants\/theme/);
    expect(card).toMatch(/useTheme\(\)/);
  });
});
