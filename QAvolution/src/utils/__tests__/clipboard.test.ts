import { setStringAsync } from 'expo-clipboard';
import { copyText } from '../clipboard';

jest.mock('expo-clipboard');

const mockSet = setStringAsync as jest.MockedFunction<typeof setStringAsync>;

describe('copyText', () => {
  beforeEach(() => {
    mockSet.mockReset();
  });

  it('returns true and passes the exact text to the clipboard', async () => {
    mockSet.mockResolvedValue(true);
    const text = '  TC-001: login\nstep 2  ';
    await expect(copyText(text)).resolves.toBe(true);
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet).toHaveBeenCalledWith(text);
  });

  it.each(['', '   ', '\n\t '])('returns false without calling clipboard for blank %j', async (text) => {
    await expect(copyText(text)).resolves.toBe(false);
    expect(mockSet).not.toHaveBeenCalled();
  });

  it('returns false without throwing when the clipboard fails', async () => {
    mockSet.mockRejectedValue(new Error('denied'));
    await expect(copyText('hello')).resolves.toBe(false);
  });
});
