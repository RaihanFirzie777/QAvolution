// Phase 6 task 4.2: preservation of the Expo Go run path (R12.1, R12.2, R12.3).
// Batas: tidak ada react-native-testing-library di proyek ini, jadi komponen (ScenarioFlow,
// GuidedRunScreen) tidak dirender. Tes berada di level fungsi murni, bridge, dan pemeriksaan
// teks sumber untuk kabel (wiring) layar.
// Validates: Requirements 12.1, 12.2, 12.3
import * as fs from 'fs';
import * as path from 'path';
import fc from 'fast-check';
import { decideOverlayMode } from '../availability';
import { createOverlayBridge, resolveOverlayMode, type OverlayNativePort } from '../bridge';
import { OverlayMessages } from '../messages';
import {
  addScenarioTestCase,
  buildProjectRun,
  confirmProjectRun,
  createProject,
  retagEvidenceDevice,
  setProjectStatus,
} from '../../../store/scenario';
import { createSeedData } from '../../../store/seed';
import type { EvidenceItem, RunTestCaseResult } from '../../../types/scenario';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');

const R12_2_MESSAGE = 'Fitur overlay dan perekaman hanya tersedia di APK.';
const NOW = new Date('2025-03-10T08:00:00.000Z');
const SEED = { counter: 0, now: 1_700_000_000_000 };
const LINK = 'https://confluence.bri.co.id/pages/viewpage.action?pageId=12345';
const TESTER = { personalNumber: '1', displayName: null };

// Port palsu: setiap metode dihitung. Di mode skip tidak satu pun boleh terpanggil.
function spyPort(): { port: OverlayNativePort; calls: string[] } {
  const calls: string[] = [];
  const fn = (name: string, value: unknown) => async () => {
    calls.push(name);
    return value;
  };
  const port = {
    canDrawOverlays: fn('canDrawOverlays', true),
    requestOverlayPermission: fn('requestOverlayPermission', { ok: true }),
    canPostNotifications: fn('canPostNotifications', true),
    requestNotificationPermission: fn('requestNotificationPermission', { ok: true }),
    startOverlay: fn('startOverlay', { ok: true }),
    stopOverlay: fn('stopOverlay', { ok: true }),
    setRunDevice: fn('setRunDevice', { ok: true }),
    takeScreenshot: fn('takeScreenshot', { ok: true }),
    startRecording: fn('startRecording', { ok: true }),
    stopRecording: fn('stopRecording', { ok: true }),
    drainOutbox: fn('drainOutbox', []),
    ackOutbox: fn('ackOutbox', { ok: true }),
  } as unknown as OverlayNativePort;
  return { port, calls };
}

describe('R12.2: Expo Go skips overlay without native calls', () => {
  it('decides skip with the exact R12.2 message even if a native module were present', () => {
    for (const nativeAvailable of [true, false]) {
      for (const platform of ['android', 'ios']) {
        expect(
          decideOverlayMode({ platform, executionEnvironment: 'storeClient', nativeAvailable }),
        ).toEqual({ mode: 'skip', message: R12_2_MESSAGE });
      }
    }
    expect(OverlayMessages.expoGoSkip).toBe(R12_2_MESSAGE);
  });

  it('skips with a non-empty message on every non-native combination', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('android', 'ios', 'web'),
        fc.constantFrom('storeClient', 'standalone', 'bare', null, undefined),
        fc.boolean(),
        (platform, executionEnvironment, nativeAvailable) => {
          const d = decideOverlayMode({ platform, executionEnvironment, nativeAvailable });
          const native = platform === 'android' && executionEnvironment !== 'storeClient' && nativeAvailable;
          if (native) return d.mode === 'native';
          return d.mode === 'skip' && d.message.length > 0;
        },
      ),
      { numRuns: 100 },
    );
  });

  it('a bridge without a port (as ScenarioFlow builds in skip mode) never throws and reports failure', async () => {
    const bridge = createOverlayBridge(null);
    expect(bridge.available).toBe(false);
    const results = await Promise.all([
      bridge.canDrawOverlays(),
      bridge.ensureOverlayPermission(),
      bridge.ensureNotificationPermission(),
      bridge.start({
        projectTitle: 'P',
        testCases: [],
        initialProgress: null,
        runDevice: null,
        messages: OverlayMessages,
        recordMaxMs: 1,
        lowStorageBytes: 1,
      }),
      bridge.stop(),
      bridge.setRunDevice('Pixel'),
      bridge.takeScreenshot('TC'),
      bridge.startRecording('TC'),
      bridge.stopRecording(),
      bridge.drainOutbox(null),
      bridge.ackOutbox('1'),
    ]);
    expect(results[0]).toBe(false);
    for (const r of results.slice(1)) expect((r as { ok: boolean }).ok).toBe(false);
  });

  it('resolveOverlayMode with no port skips in Expo Go and never touches a port', () => {
    const { port, calls } = spyPort();
    const expoGo = resolveOverlayMode({ platform: 'android', executionEnvironment: 'storeClient', port });
    expect(expoGo).toEqual({ mode: 'skip', message: R12_2_MESSAGE });
    expect(
      resolveOverlayMode({ platform: 'android', executionEnvironment: 'storeClient', port: null }),
    ).toEqual({ mode: 'skip', message: R12_2_MESSAGE });
    expect(calls).toEqual([]);
  });

  it('wiring (source check): ScenarioFlow uses a null-port bridge in skip mode and never passes overlay to the run screen', () => {
    const flow = read('screens/scenario/ScenarioFlow.tsx');
    expect(flow).toContain('native ? createDefaultOverlayBridge() : createOverlayBridge(null)');
    // Phase 8 (D3): step run merender ScenarioRunScreen tanpa overlay Phase 6.
    expect(flow).not.toContain('<GuidedRunScreen');
    expect(flow).not.toMatch(/overlay=\{/);
    expect(flow).not.toMatch(/overlaySkipMessage=\{/);
  });

  it('no module outside bridge.ts imports modules/qa-overlay at top level (safe in Expo Go)', () => {
    const bridge = read('services/overlay/bridge.ts');
    expect(bridge).not.toMatch(/^import .*modules\/qa-overlay/m);
    expect(bridge).toMatch(/require\('\.\.\/\.\.\/\.\.\/modules\/qa-overlay'\)/);
    for (const rel of [
      'screens/scenario/ScenarioFlow.tsx',
      'screens/scenario/GuidedRunScreen.tsx',
      'hooks/useRunOverlay.ts',
    ]) {
      expect(read(rel)).not.toMatch(/modules\/qa-overlay/);
    }
  });
});

describe('R12.1: Phase 4 logic is unchanged by the optional source/partial fields', () => {
  function approvedFixture() {
    const created = createProject(
      createSeedData(NOW),
      { title: 'Login', productId: 'brimo', mode: 'manual', frdText: '', trdText: '', confluenceFolderUrl: '' },
      NOW,
      SEED,
    );
    if (!created.result.ok) throw new Error('fixture');
    const projectId = created.result.value.id;
    const added = addScenarioTestCase(
      created.state,
      projectId,
      { jiraKey: '', functionName: 'Login', name: 'OK', testData: '', steps: ['Buka'], expectedResult: 'Masuk' },
      SEED,
    );
    if (!added.result.ok) throw new Error('fixture tc');
    const state = setProjectStatus(added.state, projectId, 'Approved').state;
    return { state, projectId, tcId: state.scenarioTestCases[state.scenarioTestCases.length - 1].id };
  }

  const phase4Item = (id: string, tcId: string): EvidenceItem => ({
    id,
    testCaseId: tcId,
    type: 'image',
    uri: `file:///d/evidence/${id}.jpg`,
    device: 'Pixel',
    capturedAt: '2025-01-01T00:00:00Z',
  });

  it('evidence without source/partial is kept as is by confirmProjectRun and buildProjectRun', () => {
    const { state, projectId, tcId } = approvedFixture();
    const evidence = [phase4Item('E-1', tcId)];
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: tcId, result: 'Fail', evidence }];
    const out = confirmProjectRun(state, projectId, results, NOW, NOW, TESTER, LINK, SEED);
    expect(out.result.ok).toBe(true);
    if (!out.result.ok) return;
    const run = out.result.value;
    expect(run.results[0].evidence).toEqual(evidence);
    expect('source' in run.results[0].evidence[0]).toBe(false);
    expect('partial' in run.results[0].evidence[0]).toBe(false);
    expect([run.pass, run.fail, run.blocked, run.total]).toEqual([0, 1, 0, 1]);
    // Konfirmasi run tidak lagi menandai project Completed (Phase 9 task 36.1, Requirement 20.5).
    // Hanya tombol "Tandai selesai" (markProjectCompleted) yang mengubah status ke Completed.
    expect(out.state.projects.find((p) => p.id === projectId)?.status).toBe('Approved');
    expect(out.state.projectRuns).toHaveLength(1);
    expect(out.state.activities.length).toBe(state.activities.length + 1);
    expect(out.state.lastFolderUrlByProduct.brimo).toBe(LINK);
  });

  it('counts, ids, and project state do not depend on source/partial', () => {
    const { state, projectId, tcId } = approvedFixture();
    const project = state.projects.find((p) => p.id === projectId)!;
    const tcs = state.scenarioTestCases.filter((t) => t.projectId === projectId);
    fc.assert(
      fc.property(
        fc.constantFrom<'Pass' | 'Fail' | 'Blocked' | null>('Pass', 'Fail', 'Blocked', null),
        fc.constantFrom<'manual' | 'overlay' | undefined>('manual', 'overlay', undefined),
        fc.constantFrom<boolean | undefined>(true, false, undefined),
        (result, source, partial) => {
          const plain = [{ scenarioTestCaseId: tcId, result, evidence: [phase4Item('E-1', tcId)] }];
          const extra = [
            {
              scenarioTestCaseId: tcId,
              result,
              evidence: [{ ...phase4Item('E-1', tcId), ...(source ? { source } : {}), ...(partial !== undefined ? { partial } : {}) }],
            },
          ];
          const a = buildProjectRun(project, tcs, plain, NOW, NOW, TESTER, 'RUN-1');
          const b = buildProjectRun(project, tcs, extra, NOW, NOW, TESTER, 'RUN-1');
          expect({ ...b, results: undefined }).toEqual({ ...a, results: undefined });
          expect(b.results[0].result).toBe(a.results[0].result);
          expect(b.results[0].evidence[0].id).toBe(a.results[0].evidence[0].id);
        },
      ),
      { numRuns: 100 },
    );
  });

  it('retagEvidenceDevice changes only device and keeps source/partial', () => {
    const item: EvidenceItem = { ...phase4Item('E-1', 'TC'), type: 'video', source: 'overlay', partial: true };
    const results: RunTestCaseResult[] = [{ scenarioTestCaseId: 'TC', result: null, evidence: [item] }];
    const out = retagEvidenceDevice(results, 'TC', 'E-1', 'Emulator', ['Pixel', 'Emulator']);
    expect(out[0].evidence[0]).toEqual({ ...item, device: 'Emulator' });
    const plain = retagEvidenceDevice(
      [{ scenarioTestCaseId: 'TC', result: null, evidence: [phase4Item('E-1', 'TC')] }],
      'TC',
      'E-1',
      'Emulator',
      ['Pixel', 'Emulator'],
    );
    expect('source' in plain[0].evidence[0]).toBe(false);
  });
});

describe('R12.3: the four hashed Phase 1 files stay covered by preservation.test.ts', () => {
  const preservation = read('__tests__/preservation.test.ts');
  const HASHED = ['screens/LoginScreen.tsx', 'services/briam.ts', 'utils/tokenStorage.ts', 'constants/theme.ts'];

  it.each(HASHED)('%s exists and has a 64-hex SHA-256 entry in preservation.test.ts', (rel) => {
    expect(fs.existsSync(path.join(SRC, rel))).toBe(true);
    const escaped = rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    expect(preservation).toMatch(new RegExp(`'${escaped}':\\s*'[0-9a-f]{64}'`));
  });

  it('preservation.test.ts hashes exactly these four files', () => {
    const block = preservation.match(/PHASE1_FILE_HASHES[^=]*=\s*\{([\s\S]*?)\n\};/);
    expect(block).not.toBeNull();
    const keys = [...block![1].matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1]);
    expect(keys.sort()).toEqual([...HASHED].sort());
  });
});
