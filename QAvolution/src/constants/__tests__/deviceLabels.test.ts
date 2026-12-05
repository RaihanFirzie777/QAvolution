import { DEVICE_LABELS } from '../config';

describe('DEVICE_LABELS', () => {
  it('should equal ["Android", "iOS", "Huawei"]', () => {
    expect(DEVICE_LABELS).toEqual(['Android', 'iOS', 'Huawei']);
  });

  it('should contain exactly three labels', () => {
    expect(DEVICE_LABELS).toHaveLength(3);
  });

  it('should not have empty values', () => {
    expect(DEVICE_LABELS.every((label) => label.length > 0)).toBe(true);
  });

  it('should not have duplicates', () => {
    const uniqueLabels = new Set(DEVICE_LABELS);
    expect(uniqueLabels.size).toBe(DEVICE_LABELS.length);
  });

  it('should be sorted in the expected order', () => {
    expect(DEVICE_LABELS[0]).toBe('Android');
    expect(DEVICE_LABELS[1]).toBe('iOS');
    expect(DEVICE_LABELS[2]).toBe('Huawei');
  });
});
