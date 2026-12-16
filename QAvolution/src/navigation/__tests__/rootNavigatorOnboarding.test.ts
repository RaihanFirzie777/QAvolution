// Phase 10 task 39.1 dan 41.1: gerbang onboarding di RootNavigator (Requirement 40.6, 40.8, 41.1 sampai 41.3).
// **Validates: Requirements 40.6, 40.8, 41.1, 41.2, 41.3**
import * as fs from 'fs';
import * as path from 'path';

const SRC = path.resolve(__dirname, '..', '..');
const src = fs.readFileSync(path.join(SRC, 'navigation/RootNavigator.tsx'), 'utf8');

describe('RootNavigator onboarding gate', () => {
  it('memakai fungsi gerbang dan penyimpan flag', () => {
    for (const name of ['shouldShowOnboarding', 'loadOnboardingSeen', 'loadLastPn', 'saveOnboardingSeen', 'loadBiometricEnabled']) {
      expect(src).toContain(name);
    }
    expect(src).toContain('hasSession: false');
  });

  it('OnboardingScreen dirender sebelum LoginScreen dengan key onboarding', () => {
    expect(src).toContain("'onboarding'");
    expect(src.indexOf('<OnboardingScreen')).toBeGreaterThan(-1);
    expect(src.indexOf('<OnboardingScreen')).toBeLessThan(src.indexOf('<LoginScreen'));
  });

  it('penanda disimpan dari handler login dan jalur pengguna lama, bukan dari finishOnboarding', () => {
    const finish = src.slice(src.indexOf('const finishOnboarding'), src.indexOf('const handleLoggedIn'));
    expect(finish).toContain("setOnboarding('done')");
    expect(finish).not.toContain('saveOnboardingSeen');
    const handler = src.slice(src.indexOf('const handleLoggedIn'), src.indexOf('// Mengakhiri sesi'));
    expect(handler).toContain('shouldMarkSeenOnLogin(seenRef.current)');
    expect(handler).toContain('void saveOnboardingSeen()');
    expect(handler).toContain('setSession(s)');
    expect(src).toContain('<LoginScreen onLoggedIn={handleLoggedIn} />');
    expect(src).toMatch(/!seen && \(hasLastPn \|\| enabled\)\) \{[\s\S]*?void saveOnboardingSeen\(\)/);
  });

  it('logika cold start dan sesi yang ada tetap', () => {
    expect(src).toContain('shouldClearSessionOnColdStart(enabled)');
    expect(src).toContain('clearSession()');
  });
});
