// Phase 12 task 43.3: tes sumber Layar_Export (ScExportScreen) dan sub-layar Export PDF di WorkspaceScreen, serta
// parity kunci scx.* dan ws.fab.export* id dan en. Pola tes sumber mengikuti scPreview.test.ts (tanpa
// react-native-testing-library).
// Phase 12 task 44.9: Mode_Project tersambung (state reduceExport, langkah onStep, hasil, Simpan hanya Android,
// Buka, snackbar, haptic, clearExportCache saat unmount dan sebelum export baru) dan aksi exportScPdfFromProject.
// Phase 12 task 46.2: Mode_Link tersambung (exportScPdfFromLink sesudah linkErrorKey, Notice PAT, Coba lagi) dan
// aksi exportScPdfFromLink.
// **Validates: Requirements 34.1, 34.2, 34.3, 34.4, 34.5, 34.7, 34.8, 34.9, 37.1, 37.4, 37.5, 37.6, 38.1, 38.2,
// 38.3, 38.4, 38.5, 38.6, 38.7, 38.8, 38.9, 40.1**
import * as fs from 'fs';
import * as path from 'path';

import { CONFLUENCE_ALLOWED_HOST_SUFFIXES } from '../../constants/config';
import { DICT, MODULES } from '../../i18n/locales';
import scExport from '../../i18n/locales/scExport';
import type { PdfPort } from '../../services/pdfAdapters';
import { SCX_ERROR_NOT_SC, SCX_ERROR_PAT, SCX_ERROR_READ, type ScExportDeps } from '../../services/scPdfExport';
import { SCX_ERROR_NO_PROJECT, exportScPdfFromProjectOf, scPdfLabelsOf } from '../../store/StoreProvider';
import { FOLDER_URL_MESSAGES, parseConfluenceFolderUrl } from '../../utils/confluenceFolderUrl';
import { applyExportOutcome, reduceExport, type ExportState } from '../../utils/scExportState';

const SRC = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const ws = read('screens/WorkspaceScreen.tsx');
const scx = read('screens/ScExportScreen.tsx');
const store = read('store/StoreProvider.tsx');

/** Isi fungsi bernama `name` di `src` (dari deklarasi sampai kurung kurawal penutup yang seimbang). */
function functionBody(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) return '';
  const open = src.indexOf('{', src.indexOf(')', start));
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return '';
}

describe('WorkspaceScreen: sub-layar Export PDF', () => {
  const firstReturn = ws.indexOf('if (trasherOpen && session !== null) {');
  const exportReturn = ws.indexOf('if (exportOpen && session !== null) {');

  it('exportOpen didaftarkan ke useBackClosable sebelum return bersyarat (Requirement 34.2, 34.4)', () => {
    const state = ws.indexOf('const [exportOpen, setExportOpen] = useState<boolean>(false);');
    const close = ws.indexOf('const closeExport = () => setExportOpen(false);');
    const hook = ws.indexOf('useBackClosable(exportOpen, closeExport);');
    expect(state).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(state);
    expect(hook).toBeGreaterThan(close);
    expect(firstReturn).toBeGreaterThan(hook);
    expect(exportReturn).toBeGreaterThan(firstReturn);
    // Aturan hook: tidak ada pemanggilan hook sesudah return bersyarat pertama.
    expect(ws.slice(firstReturn).match(/\buse[A-Z]\w*\(/g)).toBeNull();
  });

  it('item FAB membuka Layar_Export (butuh sesi) dan back AppBar menutupnya lewat closeExport (Requirement 34.2, 34.4)', () => {
    expect(ws).toMatch(/const openExport = \(\) => \{\s*if \(session !== null\) setExportOpen\(true\);\s*\};/);
    expect(ws).toContain("import ScExportScreen from './ScExportScreen';");
    expect(ws).toMatch(
      /if \(exportOpen && session !== null\) \{\s*return <ScExportScreen session=\{session\} onClose=\{closeExport\} \/>;\s*\}/,
    );
    expect(scx).toMatch(/<AppBar[^>]*onBack=\{onClose\}/);
  });

  it('FAB disembunyikan saat exportOpen: hanya dirender di return utama dan memakai isFabVisible dengan exportOpen (Requirement 34.3)', () => {
    const fab = ws.indexOf('<WorkspaceFab ');
    expect(ws.match(/<WorkspaceFab /g)).toHaveLength(1);
    expect(fab).toBeGreaterThan(exportReturn);
    expect(ws).toMatch(
      /\{isFabVisible\(\{ trasherOpen, sqaOpen, exportOpen \}\) \? \(\s*<WorkspaceFab onTrasher=\{openTrasher\} onSqa=\{openSqa\} onExport=\{openExport\} \/>/,
    );
  });
});

describe('ScExportScreen: mode, tombol Tempel, dan validasi link', () => {
  it('Mode_Project bawaan, segmen Project lalu Link (Requirement 34.5)', () => {
    expect(scx).toContain("type ExportMode = 'project' | 'link';");
    expect(scx).toContain("const [mode, setMode] = useState<ExportMode>('project');");
    expect(scx).toMatch(
      /options=\{\[\s*\{ value: 'project', label: t\('scx\.mode\.project'\) \},\s*\{ value: 'link', label: t\('scx\.mode\.link'\) \},\s*\]\}/,
    );
  });

  it('Mode_Project memakai exportableProjects dengan tanda SC Page (Requirement 34.6)', () => {
    expect(scx).toMatch(/import \{[^}]*\bexportableProjects,[^}]*\} from '\.\.\/utils\/scExportState';/);
    expect(scx).toContain('exportableProjects(');
    expect(scx).toMatch(/p\.hasScPage \? <Tag label=\{t\('scx\.project\.scPage'\)\}/);
  });

  it('Mode_Link: kolom link dengan tombol Tempel dari clipboard (Requirement 34.7)', () => {
    // Cabang Mode_Link: dari kolom link sampai tombol Export.
    const linkStart = scx.indexOf("<Field label={t('scx.link.label')}");
    const exportBtn = scx.indexOf("label={t('scx.export')}");
    expect(linkStart).toBeGreaterThan(scx.indexOf("mode === 'project' ?"));
    expect(exportBtn).toBeGreaterThan(linkStart);
    const linkBranch = scx.slice(linkStart, exportBtn);
    expect(linkBranch).toContain("label={t('scx.paste')}");
    expect(linkBranch).toContain("accessibilityLabel={t('scx.paste.a11y')}");
    expect(linkBranch).toContain('onPress={() => void handlePaste()}');
    expect(scx).toContain("import { getStringAsync } from 'expo-clipboard';");
    // Tempel mengisi kolom lewat changeLink (galat link lama dihapus); clipboard kosong hanya snackbar.
    const paste = functionBody(scx, 'handlePaste');
    expect(paste).toContain('await getStringAsync()');
    expect(paste).toContain("snackbar.show(t('scx.paste.empty'))");
    expect(paste).toContain('changeLink(text.trim())');
    expect(paste).toContain('if (!mountedRef.current) return;');
  });

  it('link divalidasi parseConfluenceFolderUrl dengan host BRI sebelum request (Requirement 34.8)', () => {
    const check = functionBody(scx, 'linkErrorKey');
    expect(check).toContain('parseConfluenceFolderUrl(raw.trim(), CONFLUENCE_ALLOWED_HOST_SUFFIXES)');
    expect(check).not.toMatch(/\bawait\b|fetch\(/);

    const exp = functionBody(scx, 'handleExport');
    const validate = exp.indexOf('const errorKey = linkErrorKey(link);');
    expect(validate).toBeGreaterThan(-1);
    // Link tidak valid: pesan di kolom lalu berhenti sebelum langkah lain.
    expect(exp.slice(validate)).toMatch(
      /if \(errorKey !== null\) \{[^}]*setLinkError\(errorKey\);\s*return;\s*\}/,
    );
    // Export dari link (task 46.1) hanya sesudah validasi.
    const request = exp.indexOf('void runLinkExport(link.trim());');
    expect(request).toBeGreaterThan(validate);
    expect(exp.slice(0, validate)).not.toMatch(/runLinkExport\(|exportScPdfFromLink\(|exportFromLink\(|readScPageWithEvidence\(/);
  });

  it('setiap pesan parseConfluenceFolderUrl dipetakan ke kunci scx.link.* yang ada', () => {
    for (const name of Object.keys(FOLDER_URL_MESSAGES)) {
      expect([name, scx.includes(`[FOLDER_URL_MESSAGES.${name}]: 'scx.link.`)]).toEqual([name, true]);
    }
    for (const m of scx.matchAll(/\]: '(scx\.link\.[\w.]+)'/g)) {
      expect([m[1], typeof DICT.id[m[1]], typeof DICT.en[m[1]]]).toEqual([m[1], 'string', 'string']);
    }
    expect(scx).toContain("?? 'scx.link.invalid'");
  });

  it('contoh validasi: kosong, http, kredensial, host di luar BRI, dan pola tidak dikenal ditolak; link BRI diterima', () => {
    const parse = (u: string) => parseConfluenceFolderUrl(u, CONFLUENCE_ALLOWED_HOST_SUFFIXES);
    expect(parse('https://confluence.bri.co.id/pages/viewpage.action?pageId=123456').ok).toBe(true);
    const rejected: [string, string][] = [
      ['', FOLDER_URL_MESSAGES.blank],
      ['http://confluence.bri.co.id/pages/viewpage.action?pageId=123456', FOLDER_URL_MESSAGES.notHttps],
      ['https://confluence.example.com/pages/viewpage.action?pageId=123456', FOLDER_URL_MESSAGES.hostNotAllowed],
      ['https://user:pass@confluence.bri.co.id/pages/viewpage.action?pageId=123456', FOLDER_URL_MESSAGES.credentialsInUrl],
      ['https://confluence.bri.co.id.evil.com/x/abcd', FOLDER_URL_MESSAGES.hostNotAllowed],
      ['https://confluence.bri.co.id/bukan/link/sc', FOLDER_URL_MESSAGES.unrecognized],
    ];
    for (const [url, message] of rejected) {
      const r = parse(url);
      expect([url, r.ok, r.ok ? null : r.message]).toEqual([url, false, message]);
    }
  });
});

describe('ScExportScreen: export Mode_Project tersambung (task 44.9)', () => {
  const run = functionBody(scx, 'runProjectExport');
  const exp = functionBody(scx, 'handleExport');
  const save = functionBody(scx, 'handleSave');
  const open = functionBody(scx, 'handleOpen');

  it('Mode_Project memanggil runProjectExport sesudah project dipilih; Mode_Link tetap divalidasi lebih dulu', () => {
    const pick = exp.indexOf("snackbar.show(t('scx.export.pickProject'))");
    const call = exp.indexOf('void runProjectExport(selected.id, selected.hasScPage);');
    expect(pick).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(pick);
    expect(exp.indexOf('const errorKey = linkErrorKey(link);')).toBeGreaterThan(call);
    // Tidak ada export kedua selama export berjalan.
    expect(exp).toMatch(/if \(busy \|\| runningRef\.current\) return;/);
  });

  it('state Tab_Project lewat reduceExportTabs: start lalu applyExportOutcomeTab dengan hasil service (Requirement 38.1, 38.2, 42.3)', () => {
    expect(scx).toContain('const [tabs, setTabs] = useState<ExportTabs>(INITIAL_EXPORT_TABS);');
    expect(scx).toContain('const active = tabs[mode];');
    expect(scx).not.toMatch(/\bexportState\b|setExportState/);
    expect(run).toContain("setTabs((s) => reduceExportTabs(s, 'project', { type: 'start', mode: 'project', hasScPage }));");
    expect(run).toContain('await exportScPdfFromProject(projectId, session, (s) => {');
    expect(run).toContain("setTabs((s) => applyExportOutcomeTab(s, 'project', outcome));");
    expect(run.indexOf('reduceExportTabs(')).toBeLessThan(run.indexOf('exportScPdfFromProject('));
    expect(run).not.toContain("'link'");
  });

  it('teks langkah dari onStep (dengan tab asal) dan tombol Export dari exportButtonEnabled (Requirement 38.1, 41.1-41.3)', () => {
    expect(run).toMatch(/if \(mountedRef\.current\) setStep\(\{ tab: 'project', step: s \}\);/);
    expect(scx).toContain('const busy = anyBusy(tabs);');
    expect(scx).toContain('const activeBusy = isBusy(active);');
    expect(scx).toContain('step !== null && step.tab === mode ? step.step : stepOfPhase(active)');
    expect(scx).toMatch(
      /const exportEnabled = exportButtonEnabled\(\{\s*tabs,\s*mode,\s*sourceReady: mode === 'project' \? selected !== null : link\.trim\(\) !== '',\s*\}\);/,
    );
    expect(scx).toMatch(/disabled=\{!exportEnabled\}\s*loading=\{activeBusy\}\s*loadingLabel=\{stepText\}/);
    for (const step of ['resolving', 'confluence', 'building']) {
      expect(scx).toContain(`${step}: 'scx.step.${step}',`);
    }
  });

  it('kartu hasil: nama berkas, sumber, dan alasan dari reasonMessageKey (Requirement 38.2)', () => {
    const done = scx.slice(scx.indexOf("{active.phase === 'done' ? ("));
    expect(done).toContain('{active.fileName}');
    expect(done).toContain('{t(SOURCE_KEY[active.source])}');
    expect(done).toMatch(/active\.source === 'local' && active\.reason !== undefined/);
    expect(scx).toContain("confluence: 'scx.source.confluence',");
    expect(scx).toContain("local: 'scx.source.local',");
    expect(functionBody(scx, 'reasonText')).toContain('t(reasonMessageKey(reason), { status: reason.status ?? \'-\' })');
    // Galat export tampil sebagai Notice (task 46.1: Notice PAT terpisah dan tombol Coba lagi di blok yang sama).
    const error = scx.slice(scx.indexOf("{active.phase === 'error' ? ("), scx.indexOf("{active.phase === 'done' ? ("));
    expect(error).toContain('<Notice text={t(active.messageKey)} />');
  });

  it('tombol Simpan hanya di Android, Buka selalu ada (Requirement 38.3, 38.4, 38.5)', () => {
    expect(scx.match(/label=\{t\('scx\.save'\)\}/g)).toHaveLength(1);
    expect(scx).toMatch(/\{Platform\.OS === 'android' \? \(\s*<Button\s+label=\{t\('scx\.save'\)\}/);
    const openBtn = scx.indexOf("label={t('scx.open')}");
    expect(openBtn).toBeGreaterThan(scx.indexOf("label={t('scx.save')}"));
    expect(scx.slice(openBtn)).toContain('onPress={() => void handleOpen(active.fileUri)}');
  });

  it("Simpan: saved menjadi snackbar sukses dan haptic sukses, failed snackbar galat, cancelled tanpa pesan (Requirement 38.6 sampai 38.8)", () => {
    expect(scx).toContain("import { haptic } from '../utils/haptics';");
    expect(save).toContain('await expoPdfPort.saveViaSaf(uri, fileName)');
    expect(save).toMatch(
      /if \(result === 'saved'\) \{\s*haptic\.success\(\);\s*snackbar\.show\(t\('scx\.save\.done'\)\);\s*\} else if \(result === 'failed'\) \{\s*haptic\.error\(\);\s*snackbar\.show\(t\('scx\.save\.failed'\)\);\s*\}/,
    );
    // Hanya dua pesan: sukses dan galat. 'cancelled' tidak memunculkan snackbar.
    expect(save.match(/snackbar\.show\(/g)).toHaveLength(2);
  });

  it('Buka: openPdf false menjadi snackbar galat (Requirement 38.5, 38.7)', () => {
    expect(open).toContain('await expoPdfPort.openPdf(uri)');
    expect(open).toMatch(/if \(!opened\) \{[^}]*snackbar\.show\(t\('scx\.open\.failed'\)\);\s*\}/);
  });

  it('clearExportCache seluruh Cache_Export saat unmount dan folder Tab_Project sebelum export baru (Requirement 40.1, 42.4, 42.5)', () => {
    expect(scx).toMatch(/import \{[^}]*\bclearExportCache,[^}]*\} from '\.\.\/services\/scPdfExport';/);
    expect(scx).toMatch(
      /return \(\) => \{\s*mountedRef\.current = false;[^}]*void clearExportCache\(expoPdfPort\);\s*\};\s*\}, \[\]\);/,
    );
    const clear = run.indexOf("await clearExportCache(expoPdfPort, 'project');");
    expect(clear).toBeGreaterThan(run.indexOf("reduceExportTabs(s, 'project', { type: 'start'"));
    expect(clear).toBeLessThan(run.indexOf('exportScPdfFromProject('));
    // Sebelum export hanya folder tab itu; tanpa tab hanya setelah layar ditutup selama export.
    expect(run.slice(0, run.indexOf('exportScPdfFromProject('))).not.toContain('clearExportCache(expoPdfPort);');
  });
});

describe('ScExportScreen: State_Tab per tab (Phase 12 Enhancement task 48.2)', () => {
  it('impor fungsi State_Tab dari utils/scExportState', () => {
    for (const name of [
      'INITIAL_EXPORT_TABS',
      'anyBusy',
      'applyExportOutcomeTab',
      'exportButtonEnabled',
      'reduceExportTabs',
      'resetTabOnSourceChange',
    ]) {
      expect([name, new RegExp(`import \\{[^}]*\\b${name},[^}]*\\} from '\\.\\./utils/scExportState';`).test(scx)]).toEqual([
        name,
        true,
      ]);
    }
  });

  it('semua cabang tampilan memakai active = tabs[mode] (Requirement 42.2)', () => {
    expect(scx.match(/const active = tabs\[mode\];/g)).toHaveLength(1);
    expect(scx).toContain("{active.phase === 'error' ? (");
    expect(scx).toContain("{active.phase === 'done' ? (");
    expect(scx).not.toMatch(/\btabs\.(project|link)\.phase\b/);
  });

  it('tombol Export hanya memakai exportButtonEnabled (Requirement 41.1 sampai 41.3)', () => {
    expect(scx.match(/exportButtonEnabled\(/g)).toHaveLength(1);
    expect(scx).toMatch(/disabled=\{!exportEnabled\}/);
  });

  it('project lain dipilih: resetTabOnSourceChange Tab_Project hanya bila p.id !== selectedId (Requirement 41.4)', () => {
    expect(scx).toMatch(
      /onPress=\{\(\) => \{[^}]*if \(p\.id !== selectedId\) \{\s*setSelectedId\(p\.id\);\s*setTabs\(\(s\) => resetTabOnSourceChange\(s, 'project'\)\);\s*\}\s*\}\}/,
    );
    // setSelectedId hanya dipanggil di dalam cabang yang sama dengan reset.
    expect(scx.match(/setSelectedId\(/g)).toHaveLength(1);
  });

  it('link diketik atau ditempel: changeLink me-reset Tab_Link (Requirement 41.5)', () => {
    const change = functionBody(scx, 'changeLink');
    expect(change).toContain('setLink(value);');
    expect(change).toContain('setLinkError(null);');
    expect(change).toContain("setTabs((s) => resetTabOnSourceChange(s, 'link'));");
    expect(scx).toContain('onChangeText={changeLink}');
    expect(functionBody(scx, 'handlePaste')).toContain('changeLink(text.trim());');
    // Reset hanya dari dua sumber: pemilihan project dan changeLink.
    expect(scx.match(/resetTabOnSourceChange\(s, '(project|link)'\)/g)).toHaveLength(2);
    // setLink tidak dipanggil di luar changeLink, sehingga setiap perubahan link me-reset Tab_Link.
    expect(scx.match(/\bsetLink\(/g)).toHaveLength(1);
  });

  it('clearExportCache(expoPdfPort, tab) sebelum export dan clearExportCache(expoPdfPort) saat unmount (Requirement 42.4, 42.5)', () => {
    expect(functionBody(scx, 'runProjectExport')).toContain("await clearExportCache(expoPdfPort, 'project');");
    expect(functionBody(scx, 'runLinkExport')).toContain("await clearExportCache(expoPdfPort, 'link');");
    expect(scx).toMatch(/mountedRef\.current = false;[^}]*void clearExportCache\(expoPdfPort\);/);
    expect(scx).not.toMatch(/clearExportCache\(expoPdfPort, (?!'project'\)|'link'\))/);
  });

  it('deklarasi function handleExport, handlePaste, dan linkErrorKey tetap', () => {
    expect(scx).toMatch(/^\s*function handleExport\(\) \{/m);
    expect(scx).toMatch(/^\s*async function handlePaste\(\) \{/m);
    expect(scx).toMatch(/^function linkErrorKey\(raw: string\): string \| null \{/m);
    for (const name of ['handleExport', 'handlePaste', 'linkErrorKey']) {
      expect([name, functionBody(scx, name) !== '']).toEqual([name, true]);
      expect([name, new RegExp(`const ${name}\\s*=`).test(scx)]).toEqual([name, false]);
    }
  });
});

describe('ScExportScreen: export Mode_Link tersambung (task 46.1)', () => {
  const run = functionBody(scx, 'runLinkExport');
  const exp = functionBody(scx, 'handleExport');
  const errorStart = scx.indexOf("{active.phase === 'error' ? (");
  const errorBlock = scx.slice(errorStart, scx.indexOf("{active.phase === 'done' ? ("));

  it('exportScPdfFromLink dipanggil lewat runLinkExport hanya sesudah linkErrorKey lolos (Requirement 37.1, 34.8)', () => {
    const validate = exp.indexOf('const errorKey = linkErrorKey(link);');
    const stop = exp.indexOf('setLinkError(errorKey);');
    const call = exp.indexOf('void runLinkExport(link.trim());');
    expect(validate).toBeGreaterThan(-1);
    expect(stop).toBeGreaterThan(validate);
    expect(call).toBeGreaterThan(stop);
    expect(scx).toMatch(/const \{ state, exportScPdfFromProject, exportScPdfFromLink \} = useStore\(\);/);
    expect(run).toContain('if (runningRef.current) return;');
    expect(run).toContain("setTabs((s) => reduceExportTabs(s, 'link', { type: 'start', mode: 'link', hasScPage: false }));");
    expect(run).toContain('await exportScPdfFromLink(url, session, (s) => {');
    expect(run).toContain("setTabs((s) => applyExportOutcomeTab(s, 'link', outcome));");
    expect(run).not.toContain("'project'");
    // Folder Tab_Link dibersihkan sebelum export baru (Requirement 40.1, 42.4); langkah selain resolving menjadi `resolved`.
    const clear = run.indexOf("await clearExportCache(expoPdfPort, 'link');");
    expect(clear).toBeGreaterThan(run.indexOf("reduceExportTabs(s, 'link', { type: 'start', mode: 'link'"));
    expect(clear).toBeLessThan(run.indexOf('exportScPdfFromLink('));
    expect(run.slice(0, run.indexOf('exportScPdfFromLink('))).not.toContain('clearExportCache(expoPdfPort);');
    expect(run).toContain("setStep({ tab: 'link', step: s });");
    expect(run).toMatch(
      /if \(s !== 'resolving'\) setTabs\(\(st\) => reduceExportTabs\(st, 'link', \{ type: 'resolved' \}\)\);/,
    );
  });

  it('galat PAT tampil sebagai judul scx.pat.title dan Notice scx.error.pat (Requirement 37.5)', () => {
    expect(errorStart).toBeGreaterThan(-1);
    expect(scx).toMatch(/import \{[^}]*\bSCX_ERROR_PAT,[^}]*\} from '\.\.\/services\/scPdfExport';/);
    expect(SCX_ERROR_PAT).toBe('scx.error.pat');
    expect(errorBlock).toMatch(
      /active\.messageKey === SCX_ERROR_PAT \? \([\s\S]*\{t\('scx\.pat\.title'\)\}[\s\S]*<Notice tone="warn" icon="key-outline" text=\{t\(active\.messageKey\)\} \/>[\s\S]*\) : \(\s*<Notice text=\{t\(active\.messageKey\)\} \/>\s*\)/,
    );
    for (const key of ['scx.pat.title', SCX_ERROR_PAT, SCX_ERROR_READ, SCX_ERROR_NOT_SC, 'scx.retry']) {
      expect([key, typeof DICT.id[key], typeof DICT.en[key]]).toEqual([key, 'string', 'string']);
    }
  });

  it('tombol Coba lagi (scx.retry) hanya untuk galat retryable dan menjalankan handleExport lagi (Requirement 37.6)', () => {
    const retry = errorBlock.slice(errorBlock.indexOf('{active.retryable ? ('));
    expect(retry).toMatch(
      /^\{active\.retryable \? \([\s\S]*<Button\s+label=\{t\('scx\.retry'\)\}[\s\S]*accessibilityLabel=\{t\('scx\.retry'\)\}[\s\S]*disabled=\{busy\}\s*onPress=\{handleExport\}\s*\/>\s*\) : null\}/,
    );
    expect(scx.match(/label=\{t\('scx\.retry'\)\}/g)).toHaveLength(1);
  });

  it('state Mode_Link: resolving lalu confluence; PAT tidak retryable, galat baca retryable', () => {
    const start = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'link', hasScPage: false });
    expect(start).toEqual({ phase: 'resolving' });
    const resolved = reduceExport(start, { type: 'resolved' });
    expect(resolved).toEqual({ phase: 'confluence' });
    expect(applyExportOutcome(start, { ok: false, messageKey: SCX_ERROR_PAT, retryable: false })).toEqual({
      phase: 'error',
      messageKey: SCX_ERROR_PAT,
      retryable: false,
    });
    expect(applyExportOutcome(start, { ok: false, messageKey: SCX_ERROR_READ, retryable: true })).toEqual({
      phase: 'error',
      messageKey: SCX_ERROR_READ,
      retryable: true,
    });
    const ok = { ok: true as const, uri: 'file:///cache/sc-export/SC - A.pdf', fileName: 'SC - A.pdf' };
    expect(applyExportOutcome(resolved, { ...ok, source: 'local', reason: { kind: 'not_pdf' } })).toEqual({
      phase: 'done',
      source: 'local',
      fileUri: ok.uri,
      fileName: ok.fileName,
      reason: { kind: 'not_pdf' },
    });
  });
});

describe('StoreProvider: aksi exportScPdfFromLink (task 46.1)', () => {
  it('aksi terdaftar dengan deps ScExportDeps dan memanggil exportFromLink', () => {
    expect(store).toMatch(
      /exportScPdfFromLink: \(\s*url: string,\s*session: Session,\s*onStep: \(s: ExportStep\) => void,\s*\) => Promise<ExportOutcome>;/,
    );
    const start = store.indexOf('const exportScPdfFromLink = useCallback(');
    expect(start).toBeGreaterThan(-1);
    const body = store.slice(start, store.indexOf('const value = useMemo<StoreContextValue>(', start));
    expect(body).toContain('publish: makePublishDeps(session, () => undefined),');
    expect(body).toContain('pdf: expoPdfPort,');
    expect(body).toContain('attachmentPort: expoCacheDownloadPort,');
    expect(body).toContain('labels: scPdfLabelsOf((key) => tRef.current(key)),');
    expect(body).toContain('return exportFromLink(url, deps, onStep);');
    expect(body).not.toMatch(/\bsave\(|setState\(/);
    expect(store.match(/^[ \t]+exportScPdfFromLink,\r?$/gm)).toHaveLength(2);
  });
});

describe('applyExportOutcome', () => {
  const ok = { ok: true as const, uri: 'file:///cache/sc-export/SC - A.pdf', fileName: 'SC - A.pdf' };

  it('project tanpa SC_Page: building no_sc_page lalu done lokal dengan reason', () => {
    const s = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: false });
    expect(applyExportOutcome(s, { ...ok, source: 'local', reason: { kind: 'no_sc_page' } })).toEqual({
      phase: 'done',
      source: 'local',
      fileUri: ok.uri,
      fileName: ok.fileName,
      reason: { kind: 'no_sc_page' },
    });
  });

  it('project ber-SC_Page dengan PDF_Lokal: reason dari service lewat fallback', () => {
    const s = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: true });
    expect(s.phase).toBe('confluence');
    const done = applyExportOutcome(s, { ...ok, source: 'local', reason: { kind: 'http', status: 403 } });
    expect(done).toEqual({ phase: 'done', source: 'local', fileUri: ok.uri, fileName: ok.fileName, reason: { kind: 'http', status: 403 } });
  });

  it('sumber Confluence tanpa reason', () => {
    const s = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: true });
    expect(applyExportOutcome(s, { ...ok, source: 'confluence' })).toEqual({
      phase: 'done',
      source: 'confluence',
      fileUri: ok.uri,
      fileName: ok.fileName,
    });
  });

  it('gagal menjadi error; hasil saat tidak sibuk tidak mengubah state', () => {
    const s = reduceExport({ phase: 'idle' }, { type: 'start', mode: 'project', hasScPage: false });
    expect(applyExportOutcome(s, { ok: false, messageKey: 'scx.error.build', retryable: true })).toEqual({
      phase: 'error',
      messageKey: 'scx.error.build',
      retryable: true,
    });
    const idle: ExportState = { phase: 'idle' };
    expect(applyExportOutcome(idle, { ...ok, source: 'local' })).toBe(idle);
    expect(applyExportOutcome(idle, { ok: false, messageKey: 'scx.error.build', retryable: true })).toBe(idle);
  });
});

describe('StoreProvider: aksi exportScPdfFromProject (task 44.9)', () => {
  it('aksi terdaftar dengan deps ScExportDeps (expoPdfPort, label i18n, sesi pemanggil)', () => {
    expect(store).toMatch(
      /exportScPdfFromProject: \(\s*projectId: string,\s*session: Session,\s*onStep: \(s: ExportStep\) => void,\s*\) => Promise<ExportOutcome>;/,
    );
    const body = store.slice(store.indexOf('const exportScPdfFromProject = useCallback('));
    expect(body).toContain('publish: makePublishDeps(session, () => undefined),');
    expect(body).toContain('pdf: expoPdfPort,');
    expect(body).toContain('labels: scPdfLabelsOf((key) => tRef.current(key)),');
    expect(body).toContain('localScDocumentOf(stateRef.current, projectId, session.personalNumber, new Date())');
    expect(store.match(/^[ \t]+exportScPdfFromProject,\r?$/gm)).toHaveLength(2);
  });

  it('scPdfLabelsOf: setiap label memakai kunci scx.pdf.* yang ada di id dan en', () => {
    const keys = Object.values(scPdfLabelsOf((k) => k));
    // Requirement 43.5: tanpa coverTitle dan tanpa kunci scx.pdf.coverTitle.
    expect(keys.length).toBe(19);
    expect('coverTitle' in scPdfLabelsOf((k) => k)).toBe(false);
    expect(keys).not.toContain('scx.pdf.coverTitle');
    expect(DICT.id['scx.pdf.coverTitle']).toBeUndefined();
    expect(DICT.en['scx.pdf.coverTitle']).toBeUndefined();
    for (const k of keys) {
      expect(k.startsWith('scx.pdf.')).toBe(true);
      expect([k, typeof DICT.id[k], typeof DICT.en[k]]).toEqual([k, 'string', 'string']);
    }
    const id = scPdfLabelsOf((k) => DICT.id[k]);
    expect(id.no).toBe('No. Test Case');
    expect(id.expectedResult).toBe('Expected Result');
  });

  it('exportScPdfFromProjectOf: project tidak ada atau tanpa TC menjadi galat tanpa memanggil port', async () => {
    const calls: string[] = [];
    const recorder = <T,>() =>
      new Proxy(
        {},
        {
          get: (_t, k) => () => {
            calls.push(String(k));
            throw new Error('tidak boleh dipanggil');
          },
        },
      ) as unknown as T;
    const deps: ScExportDeps = {
      publish: recorder<ScExportDeps['publish']>(),
      pdf: recorder<PdfPort>(),
      attachmentPort: recorder<ScExportDeps['attachmentPort']>(),
      labels: scPdfLabelsOf((k) => k),
      now: () => new Date(0),
      tab: 'project',
    };
    const steps: string[] = [];
    const out = await exportScPdfFromProjectOf(null, deps, (s) => steps.push(s));
    expect(out).toEqual({ ok: false, messageKey: SCX_ERROR_NO_PROJECT, retryable: false });
    expect(typeof DICT.id[SCX_ERROR_NO_PROJECT]).toBe('string');
    expect(typeof DICT.en[SCX_ERROR_NO_PROJECT]).toBe('string');
    expect(calls).toEqual([]);
    expect(steps).toEqual([]);
  });
});

describe('berkas Layar_Export tanpa dialog sistem', () => {
  it.each(['screens/ScExportScreen.tsx', 'utils/scExportState.ts'])('%s tidak memakai Alert', (rel) => {
    const src = read(rel);
    expect(src).not.toContain('Alert.alert');
    expect(src).not.toMatch(/\bAlert\b/);
  });
});

describe('kunci i18n scx.* dan ws.fab.export* (Requirement 34.9)', () => {
  const idKeys = Object.keys(scExport.id).sort();
  const enKeys = Object.keys(scExport.en).sort();

  it('scx.*: id dan en identik, semua berawalan scx., nilai tidak kosong', () => {
    expect(idKeys.length).toBeGreaterThan(0);
    expect(idKeys).toEqual(enKeys);
    for (const k of idKeys) {
      expect(k.startsWith('scx.')).toBe(true);
      expect([k, (scExport.id as Record<string, string>)[k].trim() !== '']).toEqual([k, true]);
      expect([k, (scExport.en as Record<string, string>)[k].trim() !== '']).toEqual([k, true]);
    }
  });

  it('scx.* terdaftar di DICT tanpa kunci scx.* dari modul lain', () => {
    expect(MODULES.scExport).toBe(scExport);
    for (const lang of ['id', 'en'] as const) {
      expect(Object.keys(DICT[lang]).filter((k) => k.startsWith('scx.')).sort()).toEqual(idKeys);
    }
  });

  it('setiap kunci scx.* yang dipakai di ScExportScreen tersedia di id dan en', () => {
    const used = new Set<string>();
    for (const m of scx.matchAll(/'(scx\.[^']+)'/g)) used.add(m[1]);
    expect(used.size).toBeGreaterThan(0);
    for (const key of used) {
      expect([key, typeof DICT.id[key]]).toEqual([key, 'string']);
      expect([key, typeof DICT.en[key]]).toEqual([key, 'string']);
    }
  });

  it('ws.fab.export*: tiga kunci, id dan en identik dan tidak kosong', () => {
    const mod = MODULES.workspace;
    const exportKeys = (lang: 'id' | 'en') =>
      Object.keys(mod[lang]).filter((k) => k.startsWith('ws.fab.export')).sort();
    expect(exportKeys('id')).toEqual(['ws.fab.export', 'ws.fab.export.a11y', 'ws.fab.export.subtitle']);
    expect(exportKeys('en')).toEqual(exportKeys('id'));
    for (const lang of ['id', 'en'] as const) {
      for (const k of exportKeys(lang)) expect([lang, k, mod[lang][k].trim() !== '']).toEqual([lang, k, true]);
    }
  });
});
