// Phase 10 Part 3 task 54.1: tes sumber ReadOnlyField (label di atas, kotak berbingkai, selectable, "-" untuk kosong).
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/ReadOnlyField.tsx'), 'utf8');

describe('ReadOnlyField', () => {
  it('renders the label above the box', () => {
    const label = src.indexOf('<Txt variant="small">{label}</Txt>');
    const box = src.indexOf('style={[s.box');
    expect(label).toBeGreaterThan(-1);
    expect(box).toBeGreaterThan(label);
  });

  it('draws a themed bordered box with padding', () => {
    expect(src).toMatch(/borderWidth: 1/);
    expect(src).toMatch(/borderColor: c\.line/);
    expect(src).toMatch(/borderRadius: radius\.md/);
    expect(src).toMatch(/backgroundColor: c\.surface2/);
    expect(src).toMatch(/paddingVertical: 10/);
    expect(src).toMatch(/makeStyles\(/);
    expect(src).not.toMatch(/height:/);
  });

  it('makes text selectable and shows "-" for empty values via fieldOrDash', () => {
    expect(src).toMatch(/<Txt selectable/);
    expect(src).toMatch(/const text = fieldOrDash\(value\)/);
  });

  it('supports children for custom content and an accessibility label "<label>: <value>"', () => {
    expect(src).toMatch(/children\?: React\.ReactNode/);
    expect(src).toMatch(/accessibilityLabel=\{`\$\{label\}: \$\{text\}`\}/);
  });

  it('top-aligns multiline values', () => {
    expect(src).toMatch(/multiline \? s\.boxMultiline : null/);
    expect(src).toMatch(/boxMultiline: \{ justifyContent: 'flex-start' \}/);
  });
});
