// Requirement 29.3 dan 29.5: tes sumber ringan AttachmentViewer.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';

const SRC = path.resolve(__dirname, '..', '..', '..');
const src = fs.readFileSync(path.join(SRC, 'components/defect/AttachmentViewer.tsx'), 'utf8');

describe('AttachmentViewer', () => {
  it('uses only t() keys that exist in id and en', () => {
    const keys = [...src.matchAll(/t\('(defect\.detail\.[^']+)'/g)].map((m) => m[1]);
    expect(keys.length).toBeGreaterThanOrEqual(2);
    for (const k of keys) {
      expect(DICT.id[k]).toBeDefined();
      expect(DICT.en[k]).toBeDefined();
    }
  });

  it('is an edge-to-edge Modal with its own SafeAreaProvider and system back handling', () => {
    expect(src).toContain('statusBarTranslucent');
    expect(src).toContain('navigationBarTranslucent');
    expect(src).toMatch(/<SafeAreaProvider>/);
    expect(src).toMatch(/useBackClosable\(true, onBack\)/);
    expect(src).toMatch(/onRequestClose=\{onClose\}/);
  });

  it('has a dark backdrop and one contained image, with no file name text', () => {
    expect(src).toMatch(/BACKDROP = 'rgba\(6,27,58,0\.96\)'/);
    expect(src.match(/<Image /g)).toHaveLength(1);
    expect(src).toMatch(/resizeMode="contain"/);
    // name only feeds the image accessibilityLabel, never rendered as text
    expect(src).not.toMatch(/>\s*\{name\}\s*</);
    expect(src).not.toMatch(/styles\.name/);
    expect(src.match(/<Text /g)).toHaveLength(1); // the "no preview" message only
    expect(src).toMatch(/accessibilityLabel=\{name\}/);
  });

  it('has one 44dp close button, absolute at top-right below the status bar, on a dark circle', () => {
    expect(src.match(/<Pressable/g)).toHaveLength(1);
    expect(src).toMatch(/accessibilityRole="button"/);
    expect(src).toMatch(/name="close"/);
    expect(src).toMatch(/top: insets\.top \+ 8, right: 12 \+ insets\.right/);
    expect(src).toMatch(/closeBtn: \{\s*position: 'absolute',\s*width: 44,\s*height: 44,\s*borderRadius: 22/);
    expect(src).toMatch(/backgroundColor: 'rgba\(0,0,0,0\.55\)'/);
    expect(src).not.toMatch(/left: 12|bottom: insets\.bottom \+ 8/);
  });

  it('does not touch the PAT', () => {
    expect(src).not.toMatch(/Authorization|Bearer|loadPat/);
  });
});
