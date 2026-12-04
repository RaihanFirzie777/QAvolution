import { formatScenarioTcTitle, formatTcNumber } from '../scenarioTcTitle';

describe('scenarioTcTitle', () => {
  it('pads the number to two digits', () => {
    expect(formatTcNumber(1)).toBe('01');
    expect(formatTcNumber(12)).toBe('12');
    expect(formatTcNumber(100)).toBe('100');
  });

  it('builds "TC 01 - title"', () => {
    expect(formatScenarioTcTitle(1, 'Login berhasil')).toBe('TC 01 - Login berhasil');
    expect(formatScenarioTcTitle(10, '  Transfer  ')).toBe('TC 10 - Transfer');
  });

  it('omits the separator when the title is blank', () => {
    expect(formatScenarioTcTitle(3, '   ')).toBe('TC 03');
    expect(formatScenarioTcTitle(3, undefined)).toBe('TC 03');
  });
});
